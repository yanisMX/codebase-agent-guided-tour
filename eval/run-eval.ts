import type { AnalysisConfig } from "@/config";
import { createAnalyser } from "@/core/analyser";
import type { ClaudePort, GitHubPort, LogLine } from "@/core/types";
import { createMemoryStore } from "@/adapters/memory-store";
import { scoreTour, type Reference, type TourScore } from "./score";

/**
 * Evaluation runner (architecture.md, Evaluation). It builds the analyser from the adapters it is
 * given (the CLI passes the real GitHub and Claude adapters) with a fresh in-memory store, and runs
 * `analyse` on each reference repository at its pinned commit. The analyser's own cost controls
 * apply to every run: the runner adds none and bypasses none.
 */

export type ReferenceRepository = Reference & {
  /** `owner/name`. */
  repo: string;
  /** Full 40-character commit SHA the tour is generated from. */
  sha: string;
  /** Rough cost of one analysis, for the estimate printed before spending. */
  estimatedCostUsd: number;
};

export type RepositoryResult = {
  repo: string;
  sha: string;
  /** `tour` when a validated tour was produced; otherwise the outcome kind or refusal reason. */
  outcome: string;
  score: TourScore;
  costUsd: number;
  /** The analyser's own pre-check estimate (T6), when it got that far. */
  estimatedCostUsd?: number;
  durationMs: number;
};

export type EvalTotals = { repositories: number; validity: number; quality: number; costUsd: number; durationMs: number };

/** `resolveCommit` answers the pinned SHA, so `analyse` needs no extra parameter. */
export function pinCommits(github: GitHubPort, pins: ReadonlyMap<string, string>): GitHubPort {
  return {
    getRepository: (owner, repo) => github.getRepository(owner, repo),
    openArchive: (owner, repo, sha) => github.openArchive(owner, repo, sha),
    async resolveCommit(owner, repo, branch) {
      const sha = pins.get(`${owner}/${repo}`.toLowerCase());
      return sha ? { ok: true, sha } : github.resolveCommit(owner, repo, branch);
    },
  };
}

export function estimateTotalUsd(repositories: readonly ReferenceRepository[]): number {
  return repositories.reduce((sum, r) => sum + r.estimatedCostUsd, 0);
}

export async function runEvaluation(args: {
  repositories: readonly ReferenceRepository[];
  github: GitHubPort;
  claude: ClaudePort;
  config: AnalysisConfig;
  now?: () => Date;
  /** No new repository starts once the measured spend reaches this amount. */
  maxTotalUsd: number;
}): Promise<{ results: RepositoryResult[]; totals: EvalTotals; stoppedEarly: boolean }> {
  const now = args.now ?? (() => new Date());
  const pins = new Map(args.repositories.map((r) => [r.repo.toLowerCase(), r.sha]));
  const results: RepositoryResult[] = [];
  let spent = 0;
  let stoppedEarly = false;

  for (const reference of args.repositories) {
    if (spent >= args.maxTotalUsd) {
      stoppedEarly = true;
      break;
    }
    // Fresh store and log per repository: nothing carried over, so no cache hit hides a real run.
    const logs: LogLine[] = [];
    const analyser = createAnalyser({
      github: pinCommits(args.github, pins),
      claude: args.claude,
      store: createMemoryStore(now),
      config: args.config,
      now,
      log: (line) => logs.push(line),
    });
    const outcome = await analyser.analyse({
      repoUrl: `https://github.com/${reference.repo}`,
      clientIp: null,
      requestId: `eval-${reference.repo.replace("/", "-")}`,
    });
    const log = logs.at(-1);
    const costUsd = log?.costUsd ?? 0;
    spent += costUsd;
    const tourPaths = outcome.kind === "tour" ? outcome.tour.steps.map((s) => s.path) : [];
    const score = scoreTour({
      tourPaths,
      reference,
      validator: log?.pathsChecked === undefined ? undefined : { pathsChecked: log.pathsChecked, pathsValid: log.pathsValid ?? 0 },
    });
    results.push({
      repo: reference.repo,
      sha: reference.sha,
      outcome: outcome.kind === "tour" ? "tour" : outcome.kind === "refused" ? `refused: ${outcome.refusal.reason}` : `failed: ${log?.reason ?? "unknown"}`,
      score,
      costUsd,
      ...(log?.estimatedCostUsd !== undefined ? { estimatedCostUsd: log.estimatedCostUsd } : {}),
      durationMs: log?.durationMs ?? 0,
    });
  }

  const n = results.length || 1;
  const totals: EvalTotals = {
    repositories: results.length,
    validity: results.reduce((s, r) => s + r.score.validity, 0) / n,
    // A repository without a tour scores 0: the mean must not hide failures.
    quality: results.reduce((s, r) => s + r.score.quality, 0) / n,
    costUsd: spent,
    durationMs: results.reduce((s, r) => s + r.durationMs, 0),
  };
  return { results, totals, stoppedEarly };
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const pad = (s: string, w: number) => s.padEnd(w);

/** Plain-text table, one row per repository plus a totals row. Contains no environment data. */
export function formatReport(report: { results: RepositoryResult[]; totals: EvalTotals; stoppedEarly: boolean }): string {
  const header = ["repository", "outcome", "validity", "recall", "order", "quality", "cost", "time"];
  const rows = report.results.map((r) => [
    r.repo,
    r.estimatedCostUsd !== undefined && r.outcome !== "tour" ? `${r.outcome} (estimate $${r.estimatedCostUsd.toFixed(3)})` : r.outcome,
    pct(r.score.validity),
    pct(r.score.recall),
    pct(r.score.order),
    pct(r.score.quality),
    `$${r.costUsd.toFixed(3)}`,
    `${(r.durationMs / 1000).toFixed(1)}s`,
  ]);
  const t = report.totals;
  rows.push(["TOTAL / mean", `${t.repositories} repos`, pct(t.validity), "", "", pct(t.quality), `$${t.costUsd.toFixed(3)}`, `${(t.durationMs / 1000).toFixed(1)}s`]);
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => pad(c, widths[i])).join("  ").trimEnd();
  const out = [line(header), line(widths.map((w) => "-".repeat(w))), ...rows.map(line)];
  if (report.stoppedEarly) out.push("Stopped early: the spend limit was reached before every repository ran.");
  return out.join("\n");
}
