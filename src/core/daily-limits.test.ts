import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { config, type AnalysisConfig } from "@/config";
import { createAnalyser } from "@/core/analyser";
import { createFixtureGitHub } from "@/adapters/fixture-github";
import { createMemoryStore } from "@/adapters/memory-store";
import { createScriptedClaude } from "@/adapters/scripted-claude";
import type { AnalysisOutcome, LogLine } from "@/core/types";
import { buildTarball, entry, manySourceFiles, tourEntries } from "../../test/fixtures/archives";

const START = new Date("2026-11-15T10:00:00Z").getTime();
const SALT = "test-salt";
const IP = "203.0.113.7";
const hmac = (ip: string) => createHmac("sha256", SALT).update(ip).digest("hex");
const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Seam 1: fixture GitHub, scripted Claude, in-memory store, fake clock, given client IPs. */
function setup(options: { salt?: string | undefined; config?: AnalysisConfig; onVercel?: boolean } = {}) {
  const clock = { ms: START };
  const now = () => new Date(clock.ms);
  let gate: Promise<void> = Promise.resolve();
  const github = createFixtureGitHub({
    // Every resolution gives a new commit, so each analysis of "fresh/repo" is uncached.
    "fresh/repo": {
      freshShaPerResolve: true,
      archive: async () => {
        await gate;
        return buildTarball(tourEntries());
      },
    },
    "other/repo": {
      sha: "b".repeat(40),
      archive: async () => {
        await gate;
        return buildTarball(tourEntries());
      },
    },
    "tiny/repo": { sha: "c".repeat(40), archive: () => buildTarball([entry("src/a.ts"), entry("package.json", "{}")]) },
    "many/repo": { sha: "e".repeat(40), archive: () => buildTarball(manySourceFiles(201)) },
  });
  const claude = createScriptedClaude();
  const store = createMemoryStore(now);
  const logs: LogLine[] = [];
  const analyser = createAnalyser({
    github,
    claude,
    store,
    config: options.config ?? config,
    now,
    log: (l) => logs.push(l),
    ipHashSalt: "salt" in options ? options.salt : SALT,
    onVercel: options.onVercel,
    sleep: async (ms) => {
      await nextTurn();
      clock.ms += ms;
    },
  });
  let n = 0;
  const analyse = (repo = "fresh/repo", clientIp: string | null = IP) =>
    analyser.analyse({ repoUrl: `https://github.com/${repo}`, clientIp, requestId: `req-${++n}` });
  const hold = () => {
    let release!: () => void;
    gate = new Promise<void>((resolve) => (release = resolve));
    return release;
  };
  const downloads = () => github.calls.filter((c) => c.startsWith("openArchive")).length;
  return { clock, claude, store, logs, github, analyse, hold, downloads };
}

const refusalOf = (o: AnalysisOutcome) => (o.kind === "refused" ? o.refusal : o);

describe("analyse: daily per-IP limit (seam 1, T6)", () => {
  it("refuses the 11th uncached analysis from one IP as rate_limited until the next UTC midnight, with no model call and no download", async () => {
    const t = setup();
    for (let i = 0; i < 10; i++) expect((await t.analyse()).kind).toBe("tour");
    const modelCalls = t.claude.requests.length;
    const downloads = t.downloads();

    const eleventh = await t.analyse();

    expect(refusalOf(eleventh)).toEqual({ reason: "rate_limited", retryAt: "2026-11-16T00:00:00.000Z" });
    expect(t.claude.requests.length).toBe(modelCalls);
    expect(t.downloads()).toBe(downloads);
    expect(t.logs.at(-1)).toMatchObject({ outcome: "refused", reason: "rate_limited" });
  });

  it("does not limit another IP, and starts again at the next UTC day", async () => {
    const t = setup({ config: { ...config, limits: { ...config.limits, globalAnalysesPerDay: 100 } } });
    for (let i = 0; i < 10; i++) await t.analyse();
    expect((await t.analyse("fresh/repo", "198.51.100.9")).kind).toBe("tour");
    t.clock.ms = new Date("2026-11-16T00:00:01Z").getTime();
    expect((await t.analyse()).kind).toBe("tour");
  });

  it("counts cache hits and refusals against no daily slot", async () => {
    const t = setup();
    expect((await t.analyse("other/repo")).kind).toBe("tour");
    for (let i = 0; i < 5; i++) expect(await t.analyse("other/repo")).toMatchObject({ kind: "tour", cached: true });
    for (const repo of ["tiny/repo", "many/repo", "nobody/nothing"]) expect((await t.analyse(repo)).kind).toBe("refused");
    // One analysis so far: nine more fit under the limit of ten, the next one does not.
    for (let i = 0; i < 9; i++) expect((await t.analyse()).kind).toBe("tour");
    expect(refusalOf(await t.analyse())).toMatchObject({ reason: "rate_limited" });
  });

  it("does not consume a slot for a repository refused as too expensive", async () => {
    const t = setup({ config: { ...config, limits: { ...config.limits, costPerAnalysisUsd: 0.001 } } });
    for (let i = 0; i < 12; i++) expect(refusalOf(await t.analyse("other/repo"))).toEqual({ reason: "too_expensive" });
    expect(t.store.keys().filter((k) => k.startsWith("rl:day") || k.startsWith("cap:"))).toEqual([]);
    expect(t.claude.requests).toEqual([]);
  });

  it("serves a cached repository to an IP that has used up its daily slots", async () => {
    const t = setup();
    await t.analyse("other/repo");
    for (let i = 0; i < 9; i++) await t.analyse();
    expect(refusalOf(await t.analyse())).toMatchObject({ reason: "rate_limited" });
    expect(await t.analyse("other/repo")).toMatchObject({ kind: "tour", cached: true });
  });
});

describe("analyse: global daily cap (seam 1, T6)", () => {
  it("refuses the next uncached analysis as at_capacity once 10 have run today, with no model call", async () => {
    const t = setup();
    for (let i = 0; i < 10; i++) expect((await t.analyse("fresh/repo", `198.51.100.${i}`)).kind).toBe("tour");
    const modelCalls = t.claude.requests.length;
    const downloads = t.downloads();

    const next = await t.analyse("fresh/repo", "198.51.100.200");

    expect(refusalOf(next)).toEqual({ reason: "at_capacity", retryAt: "2026-11-16T00:00:00.000Z" });
    expect(t.claude.requests.length).toBe(modelCalls);
    expect(t.downloads()).toBe(downloads);
  });
});

describe("analyse: burst limit (seam 1, T6)", () => {
  it("refuses the 31st request from one IP within 10 minutes before any GitHub call, and recovers in the next window", async () => {
    const t = setup();
    for (let i = 0; i < 30; i++) expect(refusalOf(await t.analyse("nobody/nothing"))).toEqual({ reason: "not_found" });
    const githubCalls = t.github.calls.length;

    // 10:00:00 is the start of the window 10:00 to 10:10.
    expect(refusalOf(await t.analyse("nobody/nothing"))).toEqual({ reason: "rate_limited", retryAt: "2026-11-15T10:10:00.000Z" });
    expect(t.github.calls.length).toBe(githubCalls);

    t.clock.ms += 10 * 60 * 1000;
    expect(refusalOf(await t.analyse("nobody/nothing"))).toEqual({ reason: "not_found" });
  });

  it("counts requests of another IP separately", async () => {
    const t = setup();
    for (let i = 0; i < 30; i++) await t.analyse("nobody/nothing");
    expect(refusalOf(await t.analyse("nobody/nothing", "198.51.100.9"))).toEqual({ reason: "not_found" });
  });
});

describe("analyse: the last daily slot (seam 1, T6 race)", () => {
  it("lets one of two concurrent analyses proceed and refuses the other before any model call", async () => {
    const t = setup();
    for (let i = 0; i < 9; i++) await t.analyse();
    const before = t.claude.requests.length;
    const release = t.hold();

    // Different repositories, so each owns its lock; both peek while a slot is left, then race to consume.
    const a = t.analyse("fresh/repo");
    const b = t.analyse("other/repo");
    for (let i = 0; i < 5; i++) await nextTurn();
    release();
    const outcomes = await Promise.all([a, b]);

    expect(outcomes.map((o) => o.kind).sort()).toEqual(["refused", "tour"]);
    expect(outcomes.map(refusalOf).find((o) => "reason" in o)).toMatchObject({ reason: "rate_limited" });
    // One analysis' worth of calls: 1 Haiku batch and 1 Sonnet composition.
    expect(t.claude.requests.length - before).toBe(2);
  });
});

describe("analyse: a refused race loser (seam 1, T6)", () => {
  it("does not burn a global slot when its own IP is already over the daily limit", async () => {
    const t = setup({ config: { ...config, limits: { ...config.limits, globalAnalysesPerDay: 100 } } });
    for (let i = 0; i < 9; i++) await t.analyse();
    const release = t.hold();
    const a = t.analyse("fresh/repo");
    const b = t.analyse("other/repo");
    for (let i = 0; i < 5; i++) await nextTurn();
    release();
    const outcomes = await Promise.all([a, b]);
    expect(outcomes.map((o) => o.kind).sort()).toEqual(["refused", "tour"]);
    // Ten analyses ran (9 + the winner); the refused loser took no global slot.
    expect(await t.store.get("cap:day:20261115")).toBe("10");
  });
});

describe("analyse: what the limits store (seam 1, T10)", () => {
  it("keys the counters by the HMAC of the IP, never the raw IP, each with a TTL of at most 25 hours", async () => {
    const t = setup();
    await t.analyse();
    const rl = t.store.keys().filter((k) => k.startsWith("rl:"));
    expect(rl.sort()).toEqual([`rl:burst:${hmac(IP)}:${START / 600_000}`, `rl:day:${hmac(IP)}:20261115`].sort());
    for (const key of t.store.keys()) {
      expect(key).not.toContain(IP);
      expect(await t.store.get(key)).not.toContain(IP);
    }
    for (const key of rl) expect(t.store.ttlSecondsLeft(key)).toBeLessThanOrEqual(25 * 3600);
    expect(t.store.ttlSecondsLeft(`rl:day:${hmac(IP)}:20261115`)).toBe(14 * 3600 + 3600); // until midnight (14 h) plus one hour
    expect(t.store.keys()).toContain("cap:day:20261115");
  });

  it("never writes the IP or its hash into a log line", async () => {
    const t = setup();
    for (let i = 0; i < 11; i++) await t.analyse();
    const text = JSON.stringify(t.logs);
    expect(text).not.toContain(IP);
    expect(text).not.toContain(hmac(IP));
  });

  it("fails closed when a client IP is given and no salt is configured: a generic failure, no GitHub call, nothing stored", async () => {
    const t = setup({ salt: undefined });
    const outcome = await t.analyse();
    expect(outcome).toEqual({ kind: "failed", requestId: "req-1" });
    expect(t.github.calls).toEqual([]);
    expect(t.store.keys()).toEqual([]);
    expect(t.logs[0]).toMatchObject({ outcome: "failed", reason: "ip_hash_salt_missing" });
  });

  it("skips the per-IP limits when there is no client IP (outside Vercel) but still applies the global cap", async () => {
    const t = setup({ salt: undefined });
    for (let i = 0; i < 10; i++) expect((await t.analyse("fresh/repo", null)).kind).toBe("tour");
    expect(t.store.keys().filter((k) => k.startsWith("rl:"))).toEqual([]);
    expect(refusalOf(await t.analyse("fresh/repo", null))).toMatchObject({ reason: "at_capacity" });
  });

  it("on Vercel, a request with no client IP falls into one shared unknown bucket, stored only as an HMAC", async () => {
    const t = setup({ onVercel: true, config: { ...config, limits: { ...config.limits, globalAnalysesPerDay: 100 } } });
    for (let i = 0; i < 10; i++) expect((await t.analyse("fresh/repo", null)).kind).toBe("tour");
    expect(refusalOf(await t.analyse("fresh/repo", null))).toMatchObject({ reason: "rate_limited" });
    expect(t.store.keys().filter((k) => k.startsWith("rl:day:"))).toEqual([`rl:day:${hmac("unknown")}:20261115`]);
    expect(t.store.keys().join(" ")).not.toContain("unknown");
    expect((await t.analyse("fresh/repo", "198.51.100.9")).kind).toBe("tour");
  });

  it("on Vercel without a salt, a request with no client IP fails closed", async () => {
    const t = setup({ onVercel: true, salt: undefined });
    expect(await t.analyse("fresh/repo", null)).toEqual({ kind: "failed", requestId: "req-1" });
    expect(t.github.calls).toEqual([]);
  });
});
