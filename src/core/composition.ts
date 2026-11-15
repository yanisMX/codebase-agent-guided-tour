import type { AnalysisConfig } from "@/config";
import type { UsageMeter } from "@/core/cost";
import { COMPOSE_SYSTEM, composeUser, type StructureForPrompt } from "@/core/prompts";
import { compositionOutputSchema, minStepsFor, type CompositionOutput } from "@/core/tour";
import { estimateRequestCost } from "@/core/cost";
import type { ClaudePort } from "@/core/types";

/**
 * Composition stage: one Sonnet call with the static analysis and the summaries, then the tour
 * validator (T1). A tour that does not validate is regenerated once, if the time gate allows; the
 * second failure is a failure of the analysis.
 */

export type Composition =
  | { ok: true; output: CompositionOutput; attempts: number; pathsChecked: number; pathsValid: number }
  /** `upstream`: Claude could not be reached or answered with an error; `invalid`: it answered but no tour validated. */
  | { ok: false; cause: "upstream" | "invalid"; attempts: number; pathsChecked: number; pathsValid: number };

/** Paths the model cited, read leniently, only to report how many were valid. */
function citedPaths(parsed: unknown): string[] {
  const steps = (parsed as { steps?: unknown } | null)?.steps;
  if (!Array.isArray(steps)) return [];
  return steps.flatMap((s) => (typeof s?.path === "string" ? [s.path as string] : []));
}

/** The tour validator: schema caps, then exact set membership of every path in the archive listing. */
export function validateComposition(parsed: unknown, listing: ReadonlySet<string>): CompositionOutput | null {
  const result = compositionOutputSchema(minStepsFor(listing.size)).safeParse(parsed);
  if (!result.success) return null;
  return result.data.steps.every((s) => listing.has(s.path)) ? result.data : null;
}

export async function composeTour(args: {
  structure: StructureForPrompt;
  summaries: Map<string, string>;
  listing: ReadonlySet<string>;
  claude: ClaudePort;
  config: AnalysisConfig;
  meter: UsageMeter;
  /** Milliseconds left before the analysis deadline, read before each regeneration. */
  remainingMs: () => number;
}): Promise<Composition> {
  const { config } = args;
  const user = composeUser(args.structure, args.summaries);
  const schema = compositionOutputSchema(minStepsFor(args.listing.size));
  // What one more composition would cost, planned the way the pre-check plans it (T6).
  const nextCompositionUsd = estimateRequestCost(config, "sonnet", COMPOSE_SYSTEM.length + user.length);
  let attempts = 0;
  let pathsChecked = 0;
  let pathsValid = 0;
  let lastError: "parse" | "upstream" | "invalid" = "invalid";
  while (attempts < config.models.compositionAttempts) {
    if (attempts > 0) {
      if (args.remainingMs() < config.models.retryGateMinRemainingMs) break;
      if (args.meter.totals().costUsd + nextCompositionUsd > config.limits.costPerAnalysisUsd) break;
    }
    attempts++;
    const result = await args.claude.complete({
      model: config.models.sonnet.id,
      system: COMPOSE_SYSTEM,
      user,
      schema,
      maxTokens: config.models.sonnet.maxTokens,
      // Never longer than the deadline leaves.
      timeoutMs: Math.max(1, Math.min(config.models.sonnet.timeoutMs, args.remainingMs())),
    });
    args.meter.addSonnet(result.usage);
    // The SDK has already retried an upstream failure: regenerating would only spend more.
    if (!result.ok && result.error === "upstream") {
      lastError = "upstream";
      break;
    }
    if (!result.ok) {
      lastError = "invalid";
      continue;
    }
    lastError = "invalid";
    const cited = citedPaths(result.parsed);
    pathsChecked = cited.length;
    pathsValid = cited.filter((p) => args.listing.has(p)).length;
    const output = validateComposition(result.parsed, args.listing);
    if (output) return { ok: true, output, attempts, pathsChecked, pathsValid };
  }
  return { ok: false, cause: lastError === "upstream" ? "upstream" : "invalid", attempts, pathsChecked, pathsValid };
}
