import { parseRepositoryUrl } from "@/core/url";
import type { Analyser, AnalyserDeps, AnalysisOutcome } from "@/core/types";

const SHA = /^[0-9a-f]{40}$/;

/**
 * Analysis core. Ticket 02 implements the first step only: URL validation (no network).
 * A valid URL ends in `failed` until the pipeline (tickets 03 and later) exists.
 */
export function createAnalyser(deps: AnalyserDeps): Analyser {
  return {
    async analyse({ repoUrl, requestId }) {
      const started = deps.now().getTime();
      const finish = (outcome: AnalysisOutcome, reason?: string): AnalysisOutcome => {
        deps.log({
          requestId,
          outcome: outcome.kind,
          ...(reason ? { reason } : {}),
          durationMs: deps.now().getTime() - started,
        });
        return outcome;
      };

      const parsed = parseRepositoryUrl(repoUrl);
      if (!parsed.ok) return finish({ kind: "refused", refusal: { reason: "invalid_url" } }, "invalid_url");

      return finish({ kind: "failed", requestId }, "not_implemented");
    },

    async loadTour({ owner, repo, sha }) {
      const parsed = parseRepositoryUrl(`https://github.com/${owner}/${repo}`);
      if (!parsed.ok || !SHA.test(sha)) return null;
      return null; // the tour store arrives with ticket 04
    },
  };
}
