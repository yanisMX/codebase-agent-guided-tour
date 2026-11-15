import type { AnalysisConfig } from "@/config";

export type Refusal =
  | { reason: "invalid_url" }
  | { reason: "not_found" }
  | { reason: "not_typescript" }
  | { reason: "no_source_roots" }
  | { reason: "too_many_files"; count: number }
  | { reason: "too_large" }
  | { reason: "too_expensive" }
  | { reason: "rate_limited"; retryAt: string }
  | { reason: "at_capacity"; retryAt: string };

/** Filled in by later tickets (data model in architecture.md). */
export type GuidedTour = {
  version: 1;
  repo: { owner: string; name: string; sha: string; defaultBranch: string };
};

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

export type ClaudePort = {
  complete(req: {
    model: string;
    system: string;
    user: string;
    schema: unknown;
    maxTokens: number;
    timeoutMs: number;
  }): Promise<
    | { ok: true; parsed: unknown; usage: { inputTokens: number; outputTokens: number } }
    | { ok: false; error: "parse" | "upstream"; usage?: { inputTokens: number; outputTokens: number } }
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
