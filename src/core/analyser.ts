import { parseRepositoryUrl } from "@/core/url";
import { readArchive } from "@/core/archive";
import { composeTour } from "@/core/composition";
import { createUsageMeter, estimateRequestCost } from "@/core/cost";
import { COMPOSE_SYSTEM, SUMMARISE_SYSTEM, composeUser, summariseUser } from "@/core/prompts";
import { analyseStructure } from "@/core/static-analysis";
import { planBatches, summariseFiles } from "@/core/summaries";
import { excerpt, githubFileUrl, GuidedTourSchema, tourKey, type GuidedTour } from "@/core/tour";
import type { Analyser, AnalyserDeps, AnalysisOutcome, LogLine } from "@/core/types";

const SHA = /^[0-9a-f]{40}$/;

/**
 * Analysis core: URL validation, repository resolution, archive read, static analysis, summaries,
 * composition and the tour validator. Only a validated tour is stored or returned (T1). Cost
 * controls, limits and the cache lookup belong to tickets 05 to 07.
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
      if (read.listing.length < deps.config.limits.sourceFilesMin) return refuse({ reason: "too_few_files", count: read.listing.length }, { sourceFiles: read.listing.length, sourceBytes: read.sourceBytes });
      onProgress?.({ stage: "reading_structure" });

      const sources = read.listing.map((path) => ({ path, content: read.files.get(path) ?? "" }));
      const structure = analyseStructure({ listing: read.listing, files: read.files, packageJson: read.packageJson });
      const meter = createUsageMeter(deps.config.models);
      const repoName = `${metadata.owner}/${metadata.name}`;
      const counts = { sourceFiles: read.listing.length, sourceBytes: read.sourceBytes };
      const remainingMs = () => started + deps.config.limits.analysisDeadlineMs - deps.now().getTime();

      // Cost pre-check (T6): plan every request from the real prompts, assuming the longest summaries.
      const worstSummaries = new Map(read.listing.map((path) => [path, "x".repeat(deps.config.limits.summaryChars)]));
      const estimatedCostUsd =
        planBatches(sources, deps.config.limits).reduce(
          (sum, batch) => sum + estimateRequestCost(deps.config, "haiku", SUMMARISE_SYSTEM.length + summariseUser(repoName, batch).length),
          0,
        ) + estimateRequestCost(deps.config, "sonnet", COMPOSE_SYSTEM.length + composeUser({ repo: repoName, ...structure }, worstSummaries).length);
      if (estimatedCostUsd > deps.config.limits.costPerAnalysisUsd) return refuse({ reason: "too_expensive" }, { ...counts, estimatedCostUsd });
      const measuredNow = () => {
        const totals = meter.totals();
        return {
          ...counts,
          estimatedCostUsd,
          inputTokens: totals.haiku.inputTokens + totals.sonnet.inputTokens,
          outputTokens: totals.haiku.outputTokens + totals.sonnet.outputTokens,
          haikuInputTokens: totals.haiku.inputTokens,
          haikuOutputTokens: totals.haiku.outputTokens,
          sonnetInputTokens: totals.sonnet.inputTokens,
          sonnetOutputTokens: totals.sonnet.outputTokens,
          costUsd: totals.costUsd,
        };
      };

      const summaries = await summariseFiles({
        repo: repoName,
        files: sources,
        claude: deps.claude,
        config: deps.config,
        meter,
        remainingMs,
        onProgress: (filesDone, filesTotal) => onProgress?.({ stage: "summarising", filesDone, filesTotal }),
      });
      if (remainingMs() <= 0) return finish({ kind: "failed", requestId }, { reason: "deadline", ...measuredNow() });

      onProgress?.({ stage: "composing" });
      const listing = new Set(read.listing);
      const composition = await composeTour({
        structure: { repo: repoName, ...structure },
        summaries,
        listing,
        claude: deps.claude,
        config: deps.config,
        meter,
        remainingMs,
      });
      const totals = meter.totals();
      const measured = { ...measuredNow(), compositionAttempts: composition.attempts, pathsChecked: composition.pathsChecked, pathsValid: composition.pathsValid };
      if (!composition.ok) return finish({ kind: "failed", requestId }, { reason: "invalid_tour", ...measured });

      const sha = commit.sha;
      const tour: GuidedTour = {
        version: 1,
        repo: { owner: metadata.owner, name: metadata.name, sha, defaultBranch: metadata.defaultBranch },
        generatedAt: deps.now().toISOString(),
        overview: composition.output.overview,
        steps: composition.output.steps.map((step) => ({
          ...step,
          githubUrl: githubFileUrl(metadata.owner, metadata.name, sha, step.path),
          code: excerpt(read.files.get(step.path) ?? "", deps.config.limits.codeLinesPerStep),
        })),
        usage: {
          haiku: totals.haiku,
          sonnet: totals.sonnet,
          compositionAttempts: composition.attempts,
          costUsd: totals.costUsd,
          durationMs: deps.now().getTime() - started,
        },
      };
      // The record must satisfy the schema before it is stored: nothing else is ever cached.
      if (!GuidedTourSchema.safeParse(tour).success) return finish({ kind: "failed", requestId }, { reason: "invalid_record", ...measured });
      await deps.store.set(tourKey({ owner: metadata.owner, repo: metadata.name, sha }), JSON.stringify(tour), deps.config.ttl.tourSeconds);
      return finish({ kind: "tour", tour, cached: false }, measured);
    },

    async loadTour({ owner, repo, sha }) {
      const parsed = parseRepositoryUrl(`https://github.com/${owner}/${repo}`);
      if (!parsed.ok || !SHA.test(sha)) return null;
      const stored = await deps.store.get(tourKey({ owner, repo, sha }));
      if (stored === null) return null;
      try {
        const record = GuidedTourSchema.safeParse(JSON.parse(stored));
        return record.success ? record.data : null;
      } catch {
        return null;
      }
    },
  };
}
