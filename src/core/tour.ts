import { z } from "zod";
import { config } from "@/config";

/**
 * The guided tour record (architecture.md, Data model) and the schemas of what the models return.
 * The same schemas validate model output, and the stored record on write and on read (T1).
 */

const L = config.limits;

const stepText = {
  path: z.string().min(1),
  label: z.string().min(1).max(L.labelChars),
  role: z.string().min(1).max(L.roleChars),
  why: z.string().min(1).max(L.whyChars),
};

const part = z.object({ name: z.string().min(1).max(80), description: z.string().min(1).max(200) });

const overview = z.object({
  summary: z.string().min(1).max(L.overviewSummaryChars),
  parts: z.array(part).min(L.overviewPartsMin).max(L.overviewPartsMax),
});

/** What the composition model returns, before the server adds `githubUrl` and `code`. */
export function compositionOutputSchema(minSteps: number = L.tourStepsMin) {
  return z.object({
    overview,
    steps: z
      .array(z.object(stepText))
      .min(minSteps)
      .max(L.tourStepsMax)
      .refine((steps) => new Set(steps.map((s) => s.path)).size === steps.length, { message: "duplicate paths" }),
  });
}
export type CompositionOutput = z.infer<ReturnType<typeof compositionOutputSchema>>;

/** Steps required of a repository: 5, or all its source files when it has fewer than 5 (never below the refusal floor). */
export function minStepsFor(sourceFiles: number): number {
  return Math.min(L.tourStepsMin, sourceFiles);
}

/** What the summaries model returns for one batch. */
export const SummariesOutputSchema = z.object({
  summaries: z.array(z.object({ path: z.string(), summary: z.string() })),
});

const tokens = z.object({ inputTokens: z.number().int().min(0), outputTokens: z.number().int().min(0) });

export const GuidedTourSchema = z.object({
  version: z.literal(1),
  repo: z.object({
    owner: z.string().regex(/^[A-Za-z0-9-]{1,39}$/),
    name: z.string().regex(/^[A-Za-z0-9._-]{1,100}$/),
    sha: z.string().regex(/^[0-9a-f]{40}$/),
    defaultBranch: z.string().min(1).max(250),
  }),
  generatedAt: z.string(),
  overview,
  steps: z
    .array(
      z.object({
        ...stepText,
        githubUrl: z.string().regex(/^https:\/\/github\.com\//),
        code: z.object({ text: z.string(), totalLines: z.number().int().min(0), truncated: z.boolean() }),
      }),
    )
    .min(L.sourceFilesMin)
    .max(L.tourStepsMax),
  usage: z.object({
    haiku: tokens,
    sonnet: tokens,
    compositionAttempts: z.number().int().min(1),
    costUsd: z.number().min(0),
    durationMs: z.number().min(0),
  }),
});
export type GuidedTour = z.infer<typeof GuidedTourSchema>;

/** Key layout (Data model): all lowercase. */
export function tourKey(ref: { owner: string; repo: string; sha: string }): string {
  return `tour:v1:${ref.owner}/${ref.repo}@${ref.sha}`.toLowerCase();
}

/** `https://github.com/<owner>/<repo>/blob/<sha>/<path>`, each path segment URI-encoded (T1). */
export function githubFileUrl(owner: string, name: string, sha: string, path: string): string {
  return `https://github.com/${owner}/${name}/blob/${sha}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/** First `maxLines` lines of a file and its total line count (a trailing newline does not add a line). */
export function excerpt(text: string, maxLines: number): { text: string; totalLines: number; truncated: boolean } {
  const lines = text.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return { text: lines.slice(0, maxLines).join("\n"), totalLines: lines.length, truncated: lines.length > maxLines };
}
