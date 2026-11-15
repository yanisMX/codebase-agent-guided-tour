import type { z } from "zod";
import type { AnalysisConfig } from "@/config";
import type { GuidedTour } from "@/core/tour";

export type { GuidedTour };

export type Refusal =
  | { reason: "invalid_url" }
  | { reason: "not_found" }
  | { reason: "not_typescript" }
  | { reason: "no_source_roots" }
  | { reason: "too_many_files"; count: number }
  | { reason: "too_few_files"; count: number }
  | { reason: "too_large" }
  | { reason: "too_expensive" }
  | { reason: "rate_limited"; retryAt: string }
  | { reason: "at_capacity"; retryAt: string };

export type AnalysisOutcome =
  | { kind: "tour"; tour: GuidedTour; cached: boolean }
  | { kind: "refused"; refusal: Refusal }
  | { kind: "failed"; requestId: string };

export type ProgressEvent =
  | { stage: "downloading" | "reading_structure" | "composing" }
  | { stage: "summarising"; filesDone: number; filesTotal: number }
  | { stage: "waiting" };

export type LogLine = {
  requestId: string;
  outcome: AnalysisOutcome["kind"];
  reason?: string;
  durationMs: number;
  sourceFiles?: number;
  sourceBytes?: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  /** Planned cost from the pre-check, before any model call. */
  estimatedCostUsd?: number;
  haikuInputTokens?: number;
  haikuOutputTokens?: number;
  /** Haiku batches that failed upstream (category only, never a body): makes "every batch failed" visible (T8). */
  haikuUpstreamFailures?: number;
  sonnetInputTokens?: number;
  sonnetOutputTokens?: number;
  compositionAttempts?: number;
  /** Tour validator: paths the model returned, and how many are exact members of the archive listing. */
  pathsChecked?: number;
  pathsValid?: number;
};

export type GitHubPort = {
  getRepository(
    owner: string,
    repo: string,
  ): Promise<
    | { ok: true; owner: string; name: string; private: boolean; sizeKb: number; defaultBranch: string }
    | { ok: false; error: "not_found" | "upstream_error" }
  >;
  resolveCommit(owner: string, repo: string, branch: string): Promise<{ ok: true; sha: string } | { ok: false; error: "not_found" | "upstream_error" }>;
  openArchive(
    owner: string,
    repo: string,
    sha: string,
  ): Promise<{ ok: true; contentLength?: number; body: ReadableStream<Uint8Array> } | { ok: false; error: "not_found" | "upstream_error" }>;
};

export type ClaudeRequest = {
  model: string;
  /** Instructions only (T1). */
  system: string;
  /** Untrusted material only: every file and summary wrapped in a delimiter carrying its path. */
  user: string;
  schema: z.ZodType;
  maxTokens: number;
  timeoutMs: number;
};

export type ClaudeUsage = { inputTokens: number; outputTokens: number };

/** There is deliberately no tools parameter (T1). A response that stops on `max_tokens` is `parse`. */
export type ClaudePort = {
  complete(req: ClaudeRequest): Promise<
    { ok: true; parsed: unknown; usage: ClaudeUsage } | { ok: false; error: "parse" | "upstream"; usage?: ClaudeUsage }
  >;
};

export type KeyValueStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  incr(key: string, ttlSeconds: number): Promise<number>;
  del(key: string): Promise<void>;
};

export type AnalyserDeps = {
  github: GitHubPort;
  claude: ClaudePort;
  store: KeyValueStore;
  config: AnalysisConfig;
  now: () => Date;
  log: (line: LogLine) => void;
  /** Server secret that salts the HMAC of client IPs (T10). Without it, a request that carries a client IP fails closed. */
  ipHashSalt?: string;
  /** True on Vercel: a request with no client IP then shares one "unknown" bucket instead of skipping the per-IP limits (T6). */
  onVercel?: boolean;
  /** Pause between polls of a held in-flight lock. Defaults to a timer; tests pass one that advances their fake clock. */
  sleep?: (ms: number) => Promise<void>;
};

export type Analyser = {
  analyse(req: {
    repoUrl: string;
    clientIp: string | null;
    requestId: string;
    onProgress?: (e: ProgressEvent) => void;
  }): Promise<AnalysisOutcome>;
  loadTour(ref: { owner: string; repo: string; sha: string }): Promise<GuidedTour | null>;
};
