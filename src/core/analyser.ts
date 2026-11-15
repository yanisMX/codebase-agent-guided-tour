import { parseRepositoryUrl } from "@/core/url";
import { readArchive } from "@/core/archive";
import { createLimitsGate } from "@/core/limits";
import { composeTour } from "@/core/composition";
import { createUsageMeter, estimateRequestCost } from "@/core/cost";
import { COMPOSE_SYSTEM, SUMMARISE_SYSTEM, composeUser, summariseUser } from "@/core/prompts";
import { analyseStructure } from "@/core/static-analysis";
import { planBatches, summariseFiles } from "@/core/summaries";
import { excerpt, githubFileUrl, GuidedTourSchema, tourKey, type GuidedTour } from "@/core/tour";
import type { Analyser, AnalyserDeps, AnalysisOutcome, KeyValueStore, LogLine } from "@/core/types";

const SHA = /^[0-9a-f]{40}$/;
const lockKeyOf = (ref: { owner: string; repo: string; sha: string }) => `lock:v1:${ref.owner}/${ref.repo}@${ref.sha}`.toLowerCase();

/** A stored record is re-validated on every read; one that fails the schema is treated as absent (T1). */
async function readCachedTour(store: KeyValueStore, ref: { owner: string; repo: string; sha: string }): Promise<GuidedTour | null> {
  const stored = await store.get(tourKey(ref));
  if (stored === null) return null;
  try {
    const record = GuidedTourSchema.safeParse(JSON.parse(stored));
    return record.success ? record.data : null;
  } catch {
    return null;
  }
}

class StoreFailure extends Error {}

function guardStore(inner: KeyValueStore): KeyValueStore {
  const guard = <A extends unknown[], R>(call: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
    try {
      return await call(...args);
    } catch {
      throw new StoreFailure("store");
    }
  };
  return { get: guard(inner.get), set: guard(inner.set), setIfAbsent: guard(inner.setIfAbsent), incr: guard(inner.incr), del: guard(inner.del) };
}

/**
 * Analysis core: URL validation, repository resolution, archive read, static analysis, summaries,
 * composition and the tour validator. Only a validated tour is stored or returned (T1). Cost
 * controls are ticket 05, the cache and in-flight lock ticket 06, daily limits ticket 07 (T6 order, step by step below).
 */
export function createAnalyser(deps: AnalyserDeps): Analyser {
  // Every store call goes through this wrapper: a Redis error becomes a StoreFailure, logged as `store_error`
  // (the error itself is dropped, it can carry upstream detail, T8) so `analyse` never throws for it.
  const store = guardStore(deps.store);
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  return {
    async analyse(req) {
      const started = deps.now().getTime();
      try {
        return await run(req);
      } catch (error) {
        if (!(error instanceof StoreFailure)) throw error;
        deps.log({ requestId: req.requestId, outcome: "failed", reason: "store_error", durationMs: deps.now().getTime() - started });
        return { kind: "failed", requestId: req.requestId };
      }
    },

    async loadTour({ owner, repo, sha }) {
      const parsed = parseRepositoryUrl(`https://github.com/${owner}/${repo}`);
      if (!parsed.ok || !SHA.test(sha)) return null;
      try {
        return await readCachedTour(store, { owner, repo, sha });
      } catch (error) {
        // A store outage reads as "no such tour" rather than an error page.
        if (error instanceof StoreFailure) return null;
        throw error;
      }
    },
  };

  async function run({ repoUrl, clientIp, requestId, onProgress }: Parameters<Analyser["analyse"]>[0]): Promise<AnalysisOutcome> {
    {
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

      // T6 step 1 (ticket 07): burst limit per IP hash, before any GitHub call. Without the salt a client IP cannot be keyed safely: fail closed.
      const limits = createLimitsGate({ store: store, config: deps.config, now: deps.now, clientIp, onVercel: deps.onVercel, salt: deps.ipHashSalt });
      if (!limits) return finish({ kind: "failed", requestId }, { reason: "ip_hash_salt_missing" });
      const burstRefusal = await limits.burst();
      if (burstRefusal) return refuse(burstRefusal);

      const metadata = await deps.github.getRepository(owner, repo);
      if (!metadata.ok) return metadata.error === "not_found" ? refuse({ reason: "not_found" }) : upstreamFailure();
      // Missing and private are indistinguishable on purpose (T2).
      if (metadata.private) return refuse({ reason: "not_found" });
      if (metadata.sizeKb > deps.config.limits.repoSizeKb) return refuse({ reason: "too_large" });

      const commit = await deps.github.resolveCommit(metadata.owner, metadata.name, metadata.defaultBranch);
      if (!commit.ok) return commit.error === "not_found" ? refuse({ reason: "not_found" }) : upstreamFailure();
      if (!SHA.test(commit.sha)) return upstreamFailure();

      const sha = commit.sha;
      const ref = { owner: metadata.owner, repo: metadata.name, sha };

      // T6 step 3: cache lookup on owner/repo@sha. A hit counts against no limit and costs no download or model call.
      const cachedTour = await readCachedTour(store, ref);
      if (cachedTour) return finish({ kind: "tour", tour: cachedTour, cached: true });

      // T6 step 4 (ticket 07): peek the daily IP limit and the global cap, refuse early (nothing is consumed here).
      const peekRefusal = await limits.peekDaily();
      if (peekRefusal) return refuse(peekRefusal);

      // T6 step 5: in-flight lock. The first request owns it; the others wait for its tour (or for the lock to clear).
      const lockKey = lockKeyOf(ref);
      let waiting = false;
      for (;;) {
        if (await store.setIfAbsent(lockKey, requestId, deps.config.ttl.lockSeconds)) break;
        if (!waiting) {
          waiting = true;
          onProgress?.({ stage: "waiting" });
        }
        if (deps.now().getTime() - started >= deps.config.limits.analysisDeadlineMs) return finish({ kind: "failed", requestId }, { reason: "lock_wait_timeout" });
        await sleep(deps.config.ttl.lockPollMs);
        const landed = await readCachedTour(store, ref);
        if (landed) return finish({ kind: "tour", tour: landed, cached: true });
      }
      // T6 steps 6 to 9 (download, cost pre-check, consume slots, model calls) run only while the lock is held.
      const analyseHeld = async (): Promise<AnalysisOutcome> => {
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

        // T6 step 8 (ticket 07): consume one daily IP slot and one global slot just before the first model call.
        // Two requests can pass the peek for the last slot; the one whose increment goes over is refused here.
        const consumeRefusal = await limits.consumeDaily();
        if (consumeRefusal) return refuse(consumeRefusal, counts);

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
            haikuUpstreamFailures: upstreamFailures,
          };
        };

        const { summaries, upstreamFailures } = await summariseFiles({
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
        if (!composition.ok) return finish({ kind: "failed", requestId }, { reason: composition.cause === "upstream" ? "upstream_error" : "invalid_tour", ...measured });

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
        try {
          await store.set(tourKey({ owner: metadata.owner, repo: metadata.name, sha }), JSON.stringify(tour), deps.config.ttl.tourSeconds);
        } catch (error) {
          // The model calls already cost money: the log line keeps the measured usage.
          if (error instanceof StoreFailure) return finish({ kind: "failed", requestId }, { reason: "store_error", ...measured });
          throw error;
        }
        return finish({ kind: "tour", tour, cached: false }, measured);

      };
      try {
        // The owner may have finished between our lookup and our acquiring the lock.
        const landed = await readCachedTour(store, ref);
        if (landed) return finish({ kind: "tour", tour: landed, cached: true });
        return await analyseHeld();
      } finally {
        // Only our own lock; an expired one may belong to a later analysis.
        // A store error here is ignored: the lock expires by itself and the outcome is already decided.
        try {
          if ((await store.get(lockKey)) === requestId) await store.del(lockKey);
        } catch {
          /* lock TTL cleans up */
        }
      }
    }
  }
}
