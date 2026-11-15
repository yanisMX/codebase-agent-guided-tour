import { config, type AnalysisConfig } from "@/config";
import type { ClaudePort, GitHubPort } from "@/core/types";
import { createClaudeAdapter } from "@/adapters/claude";
import { createGitHubAdapter } from "@/adapters/github";
import repos from "./repos.json";
import { estimateTotalUsd, formatReport, runEvaluation, type ReferenceRepository } from "./run-eval";

export const CONFIRM_FLAG = "--confirm-spend";

export type Adapters = { github: GitHubPort; claude: ClaudePort };

type Env = Record<string, string | undefined>;

/** The production adapters. The only place the eval reads secrets: ANTHROPIC_API_KEY, optional GITHUB_TOKEN. */
export function createRealAdapters(env: Env, cfg: AnalysisConfig = config): Adapters | null {
  if (!env.ANTHROPIC_API_KEY) return null;
  return {
    github: createGitHubAdapter({ fetch, token: env.GITHUB_TOKEN || undefined, config: cfg }),
    claude: createClaudeAdapter({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: cfg.models.sdkMaxRetries }),
  };
}

/**
 * `npm run eval -- --confirm-spend`. It costs real money, so it prints the estimated total first and
 * refuses to start without the flag. Returns the process exit code.
 */
export async function main(args: {
  argv: readonly string[];
  env: Env;
  print: (text: string) => void;
  repositories?: readonly ReferenceRepository[];
  makeAdapters?: (env: Env) => Adapters | null;
}): Promise<number> {
  const repositories = args.repositories ?? repos.repositories;
  const estimate = estimateTotalUsd(repositories);
  args.print(`Evaluation of ${repositories.length} repositories (${repositories.map((r) => r.repo).join(", ")}).`);
  args.print(`Estimated total cost: about $${estimate.toFixed(2)} of real Anthropic spend (each analysis is capped at $${config.limits.costPerAnalysisUsd.toFixed(2)}).`);
  if (!args.argv.includes(CONFIRM_FLAG)) {
    args.print(`Not started: pass ${CONFIRM_FLAG} to run it (npm run eval -- ${CONFIRM_FLAG}).`);
    return 1;
  }
  const adapters = (args.makeAdapters ?? createRealAdapters)(args.env);
  if (!adapters) {
    args.print("Not started: ANTHROPIC_API_KEY is not set in the environment.");
    return 1;
  }
  const report = await runEvaluation({ repositories, ...adapters, config, maxTotalUsd: estimate * 2 });
  args.print(formatReport(report));
  return report.results.every((r) => r.outcome === "tour") ? 0 : 2;
}
