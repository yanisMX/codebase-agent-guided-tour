import { describe, expect, it } from "vitest";
import { config } from "@/config";
import { createAnalyser } from "@/core/analyser";
import { createFixtureGitHub } from "@/adapters/fixture-github";
import { createMemoryStore } from "@/adapters/memory-store";
import { createScriptedClaude } from "@/adapters/scripted-claude";
import type { KeyValueStore, LogLine } from "@/core/types";
import { buildTarball, tourEntries } from "../../test/fixtures/archives";

type Method = keyof KeyValueStore;

/** A store whose given method throws, like Redis being unreachable. */
function brokenStore(broken: Method): KeyValueStore {
  const inner = createMemoryStore();
  const store = { ...inner } as KeyValueStore;
  store[broken] = (async () => {
    throw new Error("redis down: secret-upstream-detail");
  }) as never;
  return store;
}

function run(store: KeyValueStore, clientIp: string | null = null) {
  const github = createFixtureGitHub({ "owner/repo": { sha: "a".repeat(40), archive: () => buildTarball(tourEntries()) } });
  const logs: LogLine[] = [];
  const analyser = createAnalyser({ github, claude: createScriptedClaude(), store, config, now: () => new Date("2026-11-15T10:00:00Z"), log: (l) => logs.push(l), ipHashSalt: "s" });
  return { logs, outcome: analyser.analyse({ repoUrl: "https://github.com/owner/repo", clientIp, requestId: "req-1" }) };
}

describe("analyse: store failures (seam 1, architecture invariant: never throws)", () => {
  it.each<Method>(["get", "setIfAbsent", "set", "incr"])("returns failed with reason store_error and one log line when store.%s throws", async (method) => {
    const { logs, outcome } = run(brokenStore(method), method === "incr" ? "203.0.113.7" : null);
    expect(await outcome).toEqual({ kind: "failed", requestId: "req-1" });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ outcome: "failed", reason: "store_error", requestId: "req-1" });
    expect(JSON.stringify(logs[0])).not.toContain("secret-upstream-detail");
  });

  it("keeps the measured usage in the store_error log line when the store fails after the model calls", async () => {
    const { logs, outcome } = run(brokenStore("set"));
    expect(await outcome).toEqual({ kind: "failed", requestId: "req-1" });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ outcome: "failed", reason: "store_error" });
    expect(logs[0].costUsd).toBeGreaterThan(0);
    expect(logs[0].inputTokens).toBeGreaterThan(0);
    expect(logs[0].outputTokens).toBeGreaterThan(0);
    expect(JSON.stringify(logs[0])).not.toContain("secret-upstream-detail");
  });

  it("loadTour treats a failing store as no tour", async () => {
    const analyser = createAnalyser({ github: createFixtureGitHub({}), claude: createScriptedClaude(), store: brokenStore("get"), config, now: () => new Date(), log: () => {} });
    expect(await analyser.loadTour({ owner: "owner", repo: "repo", sha: "a".repeat(40) })).toBeNull();
  });
});
