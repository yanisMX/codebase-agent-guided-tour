import type { AnalysisConfig } from "@/config";
import { estimateTokens, type UsageMeter } from "@/core/cost";
import { SUMMARISE_SYSTEM, summariseUser } from "@/core/prompts";
import { SummariesOutputSchema } from "@/core/tour";
import type { ClaudePort } from "@/core/types";

/**
 * Summaries stage: source files in batches (at most 25 files and 80,000 estimated input tokens),
 * one Haiku call per batch, at most 3 at once. Haiku output is untrusted: it only ever feeds the
 * composition prompt as delimited data, never the page.
 */

type SourceFile = { path: string; content: string };

export function planBatches(files: SourceFile[], limits: AnalysisConfig["limits"]): SourceFile[][] {
  const batches: SourceFile[][] = [];
  let current: SourceFile[] = [];
  let tokens = 0;
  for (const file of files) {
    const fileTokens = estimateTokens(file.content.length, limits.charsPerToken);
    if (current.length > 0 && (current.length >= limits.filesPerHaikuBatch || tokens + fileTokens > limits.inputTokensPerHaikuBatch)) {
      batches.push(current);
      current = [];
      tokens = 0;
    }
    current.push(file);
    tokens += fileTokens;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

export async function summariseFiles(args: {
  repo: string;
  files: SourceFile[];
  claude: ClaudePort;
  config: AnalysisConfig;
  meter: UsageMeter;
  onProgress: (filesDone: number, filesTotal: number) => void;
  /** Milliseconds left before the analysis deadline. */
  remainingMs: () => number;
}): Promise<{ summaries: Map<string, string>; upstreamFailures: number }> {
  const { files, claude, config, meter } = args;
  const summaries = new Map<string, string>(files.map((f) => [f.path, ""]));
  const batches = planBatches(files, config.limits);
  let filesDone = 0;
  let upstreamFailures = 0;
  args.onProgress(0, files.length);

  async function runBatch(batch: SourceFile[]) {
    const result = await claude.complete({
      model: config.models.haiku.id,
      system: SUMMARISE_SYSTEM,
      user: summariseUser(args.repo, batch),
      schema: SummariesOutputSchema,
      maxTokens: config.models.haiku.maxTokens,
      timeoutMs: Math.max(1, Math.min(config.models.haiku.timeoutMs, args.remainingMs())),
    });
    meter.addHaiku(result.usage);
    if (!result.ok && result.error === "upstream") upstreamFailures++;
    // A failed or truncated batch leaves its files with empty summaries; no retry.
    if (result.ok) {
      const parsed = SummariesOutputSchema.safeParse(result.parsed);
      if (parsed.success) {
        const inBatch = new Set(batch.map((f) => f.path));
        for (const { path, summary } of parsed.data.summaries) {
          if (inBatch.has(path)) summaries.set(path, summary.slice(0, config.limits.summaryChars));
        }
      }
    }
    filesDone += batch.length;
    args.onProgress(filesDone, files.length);
  }

  let next = 0;
  const worker = async () => {
    while (next < batches.length && args.remainingMs() > 0) await runBatch(batches[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(config.limits.parallelHaikuCalls, batches.length) }, worker));
  return { summaries, upstreamFailures };
}
