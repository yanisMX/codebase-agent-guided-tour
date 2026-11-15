import { describe, expect, it } from "vitest";
import { config } from "@/config";
import { createAnalyser } from "@/core/analyser";
import { tourKey } from "@/core/tour";
import { createFixtureGitHub } from "@/adapters/fixture-github";
import { createMemoryStore } from "@/adapters/memory-store";
import { createScriptedClaude } from "@/adapters/scripted-claude";
import type { AnalysisOutcome, LogLine, ProgressEvent } from "@/core/types";
import { buildTarball, tourEntries } from "../../test/fixtures/archives";

const SHA = "a".repeat(40);
const START = new Date("2026-11-15T10:00:00Z").getTime();
const URL = "https://github.com/owner/repo";
const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Seam 1: fixture GitHub, scripted Claude, in-memory store, fake clock (sleeping advances it). */
function setup() {
  const clock = { ms: START };
  const now = () => new Date(clock.ms);
  let gate: Promise<void> = Promise.resolve();
  const github = createFixtureGitHub({
    "owner/repo": {
      sha: SHA,
      // `gate` lets a test hold the first analysis inside the download while a second request arrives.
      archive: async () => {
        await gate;
        return buildTarball(tourEntries());
      },
    },
  });
  const claude = createScriptedClaude();
  const store = createMemoryStore(now);
  const logs: LogLine[] = [];
  const analyser = createAnalyser({
    github,
    claude,
    store,
    config,
    now,
    log: (l) => logs.push(l),
    sleep: async (ms) => {
      await nextTurn();
      clock.ms += ms;
    },
  });
  const analyse = (repoUrl = URL, requestId = "req-1", onProgress?: (e: ProgressEvent) => void) =>
    analyser.analyse({ repoUrl, clientIp: null, requestId, onProgress });
  const downloads = () => github.calls.filter((c) => c.startsWith("openArchive")).length;
  const hold = () => {
    let release!: () => void;
    gate = new Promise<void>((resolve) => (release = resolve));
    return release;
  };
  return { clock, claude, store, logs, analyse, downloads, hold, github };
}

const tourOutcome = (o: AnalysisOutcome) => {
  if (o.kind !== "tour") throw new Error(`expected a tour, got ${JSON.stringify(o)}`);
  return o;
};

describe("analyse: the tour cache (seam 1, T6)", () => {
  it("returns the cached tour for a second request with zero model calls and zero downloads", async () => {
    const t = setup();
    const first = tourOutcome(await t.analyse());
    expect(first.cached).toBe(false);
    const calls = t.claude.requests.length;
    const downloads = t.downloads();
    const events: ProgressEvent[] = [];

    const second = tourOutcome(await t.analyse(URL, "req-2", (e) => events.push(e)));

    expect(second.cached).toBe(true);
    expect(second.tour).toEqual(first.tour);
    expect(t.claude.requests.length).toBe(calls);
    expect(t.downloads()).toBe(downloads);
    expect(events).toEqual([]);
    expect(t.logs.at(-1)).toMatchObject({ requestId: "req-2", outcome: "tour" });
  });

  it("keys the cache on lowercase owner/repo@sha, so Owner/Repo and owner/repo share one entry", async () => {
    const t = setup();
    tourOutcome(await t.analyse("https://github.com/Owner/Repo"));
    expect(t.store.keys().filter((k) => k.startsWith("tour:"))).toEqual([`tour:v1:owner/repo@${SHA}`]);
    const again = tourOutcome(await t.analyse(URL, "req-2"));
    expect(again.cached).toBe(true);
    expect(t.downloads()).toBe(1);
  });

  it.each([
    ["not JSON", "{nope"],
    ["JSON that is not a tour", JSON.stringify({ version: 1, steps: [] })],
  ])("treats a stored record that is %s as absent and analyses again", async (_name, record) => {
    const t = setup();
    await t.store.set(tourKey({ owner: "owner", repo: "repo", sha: SHA }), record, 60);
    const outcome = tourOutcome(await t.analyse());
    expect(outcome.cached).toBe(false);
    expect(t.downloads()).toBe(1);
    // The invalid record was replaced by the validated tour.
    expect(tourOutcome(await t.analyse(URL, "req-2")).cached).toBe(true);
  });

  it("touches the store for neither a refused URL nor a missing repository", async () => {
    const t = setup();
    await t.analyse("https://github.com/nobody/nothing");
    await t.analyse("not a url", "req-2");
    expect(t.store.keys()).toEqual([]);
  });
});

describe("analyse: in-flight sharing (seam 1, T6)", () => {
  it("lets two concurrent requests for one commit cause one download and one composition, and both get the tour", async () => {
    const t = setup();
    const release = t.hold();
    const eventsA: ProgressEvent[] = [];
    const eventsB: ProgressEvent[] = [];
    const a = t.analyse(URL, "req-a", (e) => eventsA.push(e));
    while (t.downloads() === 0) await nextTurn();
    const b = t.analyse(URL, "req-b", (e) => eventsB.push(e));
    while (!eventsB.some((e) => e.stage === "waiting")) await nextTurn();
    release();

    const [first, second] = [tourOutcome(await a), tourOutcome(await b)];
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.tour).toEqual(first.tour);
    expect(t.downloads()).toBe(1);
    expect(t.claude.callsTo("claude-sonnet-5-5")).toHaveLength(1);
    expect(eventsA.map((e) => e.stage)).not.toContain("waiting");
  });

  it("releases the lock when the analysis ends", async () => {
    const t = setup();
    await t.analyse();
    expect(t.store.keys().filter((k) => k.startsWith("lock:"))).toEqual([]);
  });

  it("does not let a lock left by a crashed analysis block a later one once it has expired after 300 s", async () => {
    const t = setup();
    await t.store.set(`lock:v1:owner/repo@${SHA}`, "crashed", config.ttl.lockSeconds);
    t.clock.ms += 301_000;
    const outcome = tourOutcome(await t.analyse());
    expect(outcome.cached).toBe(false);
    expect(t.downloads()).toBe(1);
  });

  it("takes over a lock that expires while it waits, and analyses itself", async () => {
    const t = setup();
    await t.store.set(`lock:v1:owner/repo@${SHA}`, "crashed", 30);
    const events: ProgressEvent[] = [];
    const outcome = tourOutcome(await t.analyse(URL, "req-1", (e) => events.push(e)));
    expect(events[0]).toEqual({ stage: "waiting" });
    expect(outcome.cached).toBe(false);
    expect(t.downloads()).toBe(1);
  });

  it("fails, without downloading, when the lock is still held at the 280 s deadline", async () => {
    const t = setup();
    await t.store.set(`lock:v1:owner/repo@${SHA}`, "slow", config.ttl.lockSeconds);
    expect(await t.analyse()).toEqual({ kind: "failed", requestId: "req-1" });
    expect(t.downloads()).toBe(0);
    expect(t.claude.requests).toEqual([]);
    expect(t.logs.at(-1)).toMatchObject({ outcome: "failed", reason: "lock_wait_timeout" });
  });
});
