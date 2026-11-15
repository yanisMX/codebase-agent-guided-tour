import { parseRepositoryUrl } from "@/core/url";
import { readArchive } from "@/core/archive";
import type { Analyser, AnalyserDeps, AnalysisOutcome, LogLine } from "@/core/types";

const SHA = /^[0-9a-f]{40}$/;

/**
 * Analysis core. Tickets 02 and 03 implement validation, repository resolution and the archive
 * read. A repository that passes still ends in `failed` until the tour pipeline (ticket 04) exists.
 */
export function createAnalyser(deps: AnalyserDeps): Analyser {
  return {
    async analyse({ repoUrl, requestId, onProgress }) {
      const started = deps.now().getTime();
      const finish = (outcome: AnalysisOutcome, extra: Partial<LogLine> = {}): AnalysisOutcome => {
        deps.log({ requestId, outcome: outcome.kind, ...extra, durationMs: deps.now().getTime() - started });
        return outcome;
      };
      const refuse = (refusal: Extract<AnalysisOutcome, { kind: "refused" }>["refusal"], extra: Partial<LogLine> = {}) =>
        finish({ kind: "refused", refusal }, { reason: refusal.reason, ...extra });
      // Upstream failures are logged by category only, never by the upstream body (T5, T8).
      const upstreamFailure = () => finish({ kind: "failed", requestId }, { reason: "upstream_error" });

      const parsed = parseRepositoryUrl(repoUrl);
      if (!parsed.ok) return refuse({ reason: "invalid_url" });
      const { owner, repo } = parsed;

      const metadata = await deps.github.getRepository(owner, repo);
      if (!metadata.ok) return metadata.error === "not_found" ? refuse({ reason: "not_found" }) : upstreamFailure();
      // Missing and private are indistinguishable on purpose (T2).
      if (metadata.private) return refuse({ reason: "not_found" });
      if (metadata.sizeKb > deps.config.limits.repoSizeKb) return refuse({ reason: "too_large" });

      const commit = await deps.github.resolveCommit(metadata.owner, metadata.name, metadata.defaultBranch);
      if (!commit.ok) return commit.error === "not_found" ? refuse({ reason: "not_found" }) : upstreamFailure();
      if (!SHA.test(commit.sha)) return upstreamFailure();

      onProgress?.({ stage: "downloading" });
      const archive = await deps.github.openArchive(metadata.owner, metadata.name, commit.sha);
      if (!archive.ok) return archive.error === "not_found" ? refuse({ reason: "not_found" }) : upstreamFailure();

      const read = await readArchive(archive, deps.config.limits);
      if (!read.ok) {
        if ("error" in read) return finish({ kind: "failed", requestId }, { reason: "unreadable_archive" });
        return refuse(read.refusal);
      }
      onProgress?.({ stage: "reading_structure" });

      return finish(
        { kind: "failed", requestId },
        { reason: "not_implemented", sourceFiles: read.listing.length, sourceBytes: read.sourceBytes },
      );
    },

    async loadTour({ owner, repo, sha }) {
      const parsed = parseRepositoryUrl(`https://github.com/${owner}/${repo}`);
      if (!parsed.ok || !SHA.test(sha)) return null;
      return null; // the tour store arrives with ticket 04
    },
  };
}
