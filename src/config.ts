/**
 * The one place for every limit, model setting, price and timeout (T6).
 * Nothing else hard-codes a number from the architecture's Limits table.
 */
export const config = {
  limits: {
    requestBodyBytes: 2 * 1024,
    urlChars: 300,
    burstPerIpPer10Min: 30,
    analysesPerIpPerDay: 10,
    globalAnalysesPerDay: 10,
    repoSizeKb: 250_000,
    archiveCompressedBytes: 25 * 1024 * 1024,
    archiveUncompressedBytes: 100 * 1024 * 1024,
    archiveEntries: 20_000,
    downloadParseMs: 20_000,
    redirectsOnDownload: 1,
    bytesPerSourceFile: 128 * 1024,
    sourceFiles: 200,
    /** Fewer source files than this is refused (`too_few_files`). */
    sourceFilesMin: 3,
    totalSourceBytes: 1.5 * 1024 * 1024,
    packageJsonBytes: 256 * 1024,
    filesPerHaikuBatch: 25,
    /** Token estimate for planning: `ceil(chars / charsPerToken)` (spike: chars / 3 under-estimated). */
    charsPerToken: 1.8,
    inputTokensPerHaikuBatch: 80_000,
    /** Added to every planned request in the cost estimate: the output schema the API injects and message framing. */
    requestOverheadTokens: 500,
    parallelHaikuCalls: 3,
    summaryChars: 400,
    tourStepsMin: 5,
    tourStepsMax: 10,
    labelChars: 60,
    roleChars: 280,
    whyChars: 400,
    overviewSummaryChars: 600,
    overviewPartsMin: 2,
    overviewPartsMax: 6,
    codeLinesPerStep: 500,
    costPerAnalysisUsd: 0.3, // user decision 2026-11-15: was 0.20, hono (189 files) was refused at a 0.253 estimate
    analysisDeadlineMs: 280_000,
    githubMetadataTimeoutMs: 10_000,
  },
  models: {
    haiku: {
      id: "claude-haiku-5-5",
      maxTokens: 4_000,
      timeoutMs: 45_000,
      usdPerMTok: { in: 0.1, out: 0.5, inAbove100k: 0.5, outAbove100k: 2.5 },
    },
    sonnet: { id: "claude-sonnet-5-5", maxTokens: 4_096, timeoutMs: 150_000, usdPerMTok: { in: 2, out: 10 } },
    sdkMaxRetries: 2,
    compositionAttempts: 2,
    retryGateMinRemainingMs: 130_000,
  },
  ttl: {
    tourSeconds: 30 * 24 * 3600,
    lockSeconds: 300,
    lockPollMs: 3_000,
    burstSeconds: 600,
    /** Daily per-IP counters live until the next UTC midnight plus this (T10: at most 25 h in all). */
    dayCounterGraceSeconds: 3600,
    /** The global daily counter holds no personal data. */
    capSeconds: 48 * 3600,
  },
  route: { maxDurationSeconds: 300 },
} as const;

type Widen<T> = { -readonly [K in keyof T]: T[K] extends number ? number : T[K] extends string ? string : Widen<T[K]> };

/** The config's shape with plain `number` and `string` leaves, so tests can inject smaller limits. */
export type AnalysisConfig = Widen<typeof config>;
