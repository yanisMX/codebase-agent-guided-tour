import { describe, expect, it } from "vitest";
import { config, type AnalysisConfig } from "@/config";
import { createAnalyser } from "@/core/analyser";
import { COMPOSE_SYSTEM, SUMMARISE_SYSTEM, delimitedPaths } from "@/core/prompts";
import { createFixtureGitHub } from "@/adapters/fixture-github";
import { createMemoryStore } from "@/adapters/memory-store";
import { createScriptedClaude, ok, queue, tourOf, usage, type Responder } from "@/adapters/scripted-claude";
import type { LogLine } from "@/core/types";
import { buildTarball, entry, TOP, TOUR_PATHS, tourEntries, type FixtureEntry } from "../../test/fixtures/archives";

const URL = "https://github.com/owner/repo";
const HAIKU = "claude-haiku-5-5";
const SONNET = "claude-sonnet-5-5";
const START = new Date("2026-11-15T10:00:00Z").getTime();

function setup(options: { entries?: FixtureEntry[]; haiku?: Responder; sonnet?: Responder; config?: AnalysisConfig; clock?: { ms: number } } = {}) {
  const github = createFixtureGitHub({ "owner/repo": { sha: "a".repeat(40), archive: () => buildTarball(options.entries ?? tourEntries()) } });
  const claude = createScriptedClaude({ haiku: options.haiku, sonnet: options.sonnet });
  const logs: LogLine[] = [];
  const clock = options.clock ?? { ms: START };
  const analyser = createAnalyser({ github, claude, store: createMemoryStore(), config: options.config ?? config, now: () => new Date(clock.ms), log: (l) => logs.push(l) });
  const analyse = () => analyser.analyse({ repoUrl: URL, clientIp: null, requestId: "req-1" });
  return { claude, logs, clock, analyse };
}

const step = (path: string) => ({ path, label: "L", role: "R", why: "W" });
const validTour = () => ({ ...tourOf([]), steps: TOUR_PATHS.map(step) });
const missingTour = () => ({ ...tourOf([]), steps: [...TOUR_PATHS.slice(0, 4).map(step), step("src/nope.ts")] });
/** Haiku that writes a summary of exactly the maximum length, so the composition prompt is the worst case the estimate plans for. */
const maxSummaries: Responder = (req) =>
  ok({ summaries: delimitedPaths(req.user, "file").map((path) => ({ path, summary: "x".repeat(config.limits.summaryChars) })) });
const withClock = (clock: { ms: number }, advance: number, inner: Responder): Responder => (req, i) => {
  clock.ms += advance;
  return inner(req, i);
};

describe("analyse: cost pre-check (seam 1, T6)", () => {
  it("refuses an analysis whose estimate is over the per-analysis budget as too_expensive with zero model calls", async () => {
    // 200 files of 7,500 chars: 1.5 MB of source, the largest the limits allow, against a $0.20 budget.
    const entries = Array.from({ length: 200 }, (_, i) => entry(`src/f${i}.ts`, `// ${"a".repeat(7_490)}\n`));
    const budget = { ...config, limits: { ...config.limits, costPerAnalysisUsd: 0.2 } };
    const { analyse, claude, logs } = setup({ entries, config: budget });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "too_expensive" } });
    expect(claude.requests).toEqual([]);
    expect(logs[0]).toMatchObject({ outcome: "refused", reason: "too_expensive" });
    expect(logs[0].estimatedCostUsd).toBeGreaterThan(0.2);
  });

  it("estimates from ceil(chars / 1.8) per input, max_tokens per output and the config prices", async () => {
    const { analyse, claude, logs } = setup({ haiku: maxSummaries });
    expect((await analyse()).kind).toBe("tour");
    // Independent arithmetic: the prompts the scripted model actually received, priced by hand.
    // Haiku: $0.10 / MTok in, $0.50 / MTok out; Sonnet: $2 / MTok in, $10 / MTok out; 500 tokens overhead per request.
    const tokens = (r: { system: string; user: string }) => Math.ceil((r.system.length + r.user.length) / 1.8) + 500;
    const [haiku] = claude.callsTo(HAIKU);
    const [sonnet] = claude.callsTo(SONNET);
    expect(haiku.system).toBe(SUMMARISE_SYSTEM);
    expect(sonnet.system).toBe(COMPOSE_SYSTEM);
    expect(claude.callsTo(HAIKU)).toHaveLength(1);
    const expected = (tokens(haiku) * 0.1 + 4_000 * 0.5) / 1e6 + (tokens(sonnet) * 2 + 4_096 * 10) / 1e6;
    expect(logs[0].estimatedCostUsd).toBeCloseTo(expected, 9);
    expect(expected).toBeGreaterThan(0.04); // dominated by the 4,096 Sonnet output tokens
  });

  it("allows an analysis whose estimate equals the limit and refuses one just below it", async () => {
    const probe = setup({ haiku: maxSummaries });
    await probe.analyse();
    const estimate = probe.logs[0].estimatedCostUsd as number;
    const limit = (usd: number) => ({ ...config, limits: { ...config.limits, costPerAnalysisUsd: usd } });
    const at = setup({ haiku: maxSummaries, config: limit(estimate) });
    expect((await at.analyse()).kind).toBe("tour");
    const below = setup({ haiku: maxSummaries, config: limit(estimate - 0.000001) });
    expect(await below.analyse()).toEqual({ kind: "refused", refusal: { reason: "too_expensive" } });
    expect(below.claude.requests).toEqual([]);
  });
});

describe("analyse: constant call parameters (seam 1, T6)", () => {
  it("sends max_tokens 4,000 to Haiku and 4,096 to Sonnet and the configured timeouts, whatever the input size", async () => {
    const small = setup();
    await small.analyse();
    const big = setup({ entries: Array.from({ length: 30 }, (_, i) => entry(`src/f${i}.ts`, `// ${"a".repeat(5_000)}\n`)) });
    await big.analyse();
    expect(big.claude.callsTo(HAIKU).length).toBeGreaterThan(1);
    for (const { claude } of [small, big]) {
      expect(claude.requests.length).toBeGreaterThan(1);
      for (const req of claude.requests) {
        const haiku = req.model === HAIKU;
        expect(req.maxTokens).toBe(haiku ? 4_000 : 4_096);
        expect(req.timeoutMs).toBe(haiku ? 45_000 : 150_000);
      }
    }
  });

  it("never gives a call more time than the deadline leaves", async () => {
    const clock = { ms: START };
    const { analyse, claude } = setup({ clock, haiku: withClock(clock, 200_000, maxSummaries) });
    await analyse();
    expect(claude.callsTo(SONNET)[0].timeoutMs).toBe(80_000);
  });
});

describe("analyse: retry gate on spend and time (seam 1, T6)", () => {
  it("fails without a second Sonnet call when measured spend leaves no room for another composition", async () => {
    // 110,000 in + 4,096 out is about $0.26 measured; a new composition is estimated at about $0.05: over $0.30.
    const { analyse, claude, logs } = setup({ sonnet: () => ok(missingTour(), usage(110_000, 4_096)) });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
    expect(claude.callsTo(SONNET)).toHaveLength(1);
    expect(logs[0]).toMatchObject({ outcome: "failed", compositionAttempts: 1 });
  });

  it("retries when measured spend plus a new composition estimate stays within the limit", async () => {
    const { analyse, claude } = setup({ sonnet: queue(ok(missingTour(), usage(1_000, 500)), ok(validTour(), usage(1_000, 500))) });
    expect((await analyse()).kind).toBe("tour");
    expect(claude.callsTo(SONNET)).toHaveLength(2);
  });

  it("skips the retry when less than 130 s remain, and retries at exactly 130 s", async () => {
    for (const [elapsed, calls] of [[150_001, 1], [150_000, 2]] as const) {
      const clock = { ms: START };
      const { analyse, claude } = setup({
        clock,
        sonnet: () => {
          clock.ms = START + elapsed;
          return ok(missingTour(), usage(1_000, 500));
        },
      });
      expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
      expect(claude.callsTo(SONNET)).toHaveLength(calls);
    }
  });
});

describe("analyse: the 280 s deadline (seam 1, T6)", () => {
  it("fails without composing when the deadline is reached during the summaries", async () => {
    const clock = { ms: START };
    const { analyse, claude, logs } = setup({ clock, haiku: withClock(clock, 280_000, maxSummaries) });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
    expect(claude.callsTo(SONNET)).toHaveLength(0);
    expect(logs[0]).toMatchObject({ outcome: "failed", reason: "deadline" });
  });

  it("starts no further summary batch once the deadline is reached", async () => {
    const clock = { ms: START };
    const entries = Array.from({ length: 150 }, (_, i) => entry(`src/f${i}.ts`, `// ${i}\n`)); // 6 batches of 25 files
    const { analyse, claude } = setup({ clock, entries, haiku: withClock(clock, 280_000, maxSummaries) });
    expect((await analyse()).kind).toBe("failed");
    expect(claude.callsTo(HAIKU).length).toBeLessThanOrEqual(3); // at most the 3 workers' first batches
  });

  it("fails when the composition ends after the deadline with an invalid tour", async () => {
    const clock = { ms: START };
    const { analyse } = setup({ clock, sonnet: withClock(clock, 280_000, () => ok(missingTour())) });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
  });
});

describe("analyse: usage recording (seam 1, T5, T8)", () => {
  it("records tokens per model, attempts, cost and duration in the tour and in one log line without secrets or bodies", async () => {
    const clock = { ms: START };
    const { analyse, logs } = setup({
      clock,
      haiku: (req) => ok({ summaries: delimitedPaths(req.user, "file").map((path) => ({ path, summary: "s" })) }, usage(10_000, 500)),
      sonnet: withClock(clock, 12_345, () => ok(validTour(), usage(2_000, 1_500))),
    });
    const outcome = await analyse();
    if (outcome.kind !== "tour") throw new Error("expected a tour");
    // Haiku: (10,000 * 0.10 + 500 * 0.50) / 1e6 = 0.00125; Sonnet: (2,000 * 2 + 1,500 * 10) / 1e6 = 0.019.
    expect(outcome.tour.usage).toEqual({
      haiku: { inputTokens: 10_000, outputTokens: 500 },
      sonnet: { inputTokens: 2_000, outputTokens: 1_500 },
      compositionAttempts: 1,
      costUsd: expect.closeTo(0.02025, 9),
      durationMs: 12_345,
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      outcome: "tour",
      haikuInputTokens: 10_000,
      haikuOutputTokens: 500,
      sonnetInputTokens: 2_000,
      sonnetOutputTokens: 1_500,
      compositionAttempts: 1,
      durationMs: 12_345,
    });
    expect(logs[0].costUsd).toBeCloseTo(0.02025, 9);
    expect(Object.keys(logs[0]).sort()).toEqual(
      ["compositionAttempts", "costUsd", "durationMs", "estimatedCostUsd", "haikuInputTokens", "haikuOutputTokens", "haikuUpstreamFailures", "inputTokens", "outcome", "outputTokens", "pathsChecked", "pathsValid", "requestId", "sonnetInputTokens", "sonnetOutputTokens", "sourceBytes", "sourceFiles"],
    );
  });

  it("logs measured usage for a failed analysis, an upstream Sonnet error as upstream_error", async () => {
    const { analyse, logs } = setup({ sonnet: () => ({ ok: false, error: "upstream" }) });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ outcome: "failed", reason: "upstream_error", compositionAttempts: 1, sonnetInputTokens: 0, haikuUpstreamFailures: 0 });
    expect(logs[0].haikuInputTokens).toBeGreaterThan(0);
  });

  it("logs upstream_error and the count of failed Haiku calls when every Claude call fails upstream", async () => {
    const down: Responder = () => ({ ok: false, error: "upstream" });
    const { analyse, logs, claude } = setup({ haiku: down, sonnet: down });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ outcome: "failed", reason: "upstream_error", haikuUpstreamFailures: claude.callsTo(HAIKU).length });
    expect(logs[0].haikuUpstreamFailures).toBeGreaterThan(0);
    expect(JSON.stringify(logs[0])).not.toMatch(/body|secret/i);
  });

  it("keeps invalid_tour for a Sonnet answer that never validates", async () => {
    const { analyse, logs } = setup({ sonnet: () => ok(missingTour()) });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
    expect(logs[0]).toMatchObject({ reason: "invalid_tour", haikuUpstreamFailures: 0 });
  });
});

describe("analyse: tiny repositories (seam 1, user decision 2026-11-15)", () => {
  const tiny = (count: number): FixtureEntry[] => Array.from({ length: count }, (_, i) => entry(`src/f${i}.ts`));

  it.each([1, 2])("refuses %i source file(s) as too_few_files with the count, before any model call", async (count) => {
    const { analyse, claude, logs } = setup({ entries: tiny(count) });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "too_few_files", count } });
    expect(claude.requests).toEqual([]);
    expect(logs[0]).toMatchObject({ outcome: "refused", reason: "too_few_files" });
  });

  it.each([3, 4])("accepts %i source files and validates a tour of min(5, count) steps", async (count) => {
    const paths = tiny(count).map((e) => e.name.slice(TOP.length + 1));
    const { analyse, claude } = setup({ entries: tiny(count), sonnet: () => ok({ ...tourOf([]), steps: paths.map(step) }) });
    const outcome = await analyse();
    expect(outcome.kind).toBe("tour");
    if (outcome.kind === "tour") expect(outcome.tour.steps).toHaveLength(count);
    expect(claude.callsTo(SONNET)).toHaveLength(1);
  });

  it("still rejects a tour with fewer steps than min(5, count)", async () => {
    const paths = tiny(4).map((e) => e.name.slice(TOP.length + 1));
    const { analyse } = setup({ entries: tiny(4), sonnet: () => ok({ ...tourOf([]), steps: paths.slice(0, 3).map(step) }) });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
  });
});
