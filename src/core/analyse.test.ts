import { describe, expect, it } from "vitest";
import { config } from "@/config";
import { createAnalyser } from "@/core/analyser";
import { createFixtureGitHub, createUnreachableClaude } from "@/adapters/fixture-github";
import { createMemoryStore } from "@/adapters/memory-store";
import type { LogLine } from "@/core/types";
import { buildTarball, validEntries } from "../../test/fixtures/archives";

function setup() {
  const github = createFixtureGitHub({ "owner/repo": { archive: () => buildTarball(validEntries()) } });
  const store = createMemoryStore();
  const logs: LogLine[] = [];
  const analyser = createAnalyser({
    github,
    claude: createUnreachableClaude(),
    store,
    config,
    now: () => new Date("2026-11-15T10:00:00Z"),
    log: (l) => logs.push(l),
  });
  const analyse = (repoUrl: string) => analyser.analyse({ repoUrl, clientIp: null, requestId: "req-1" });
  return { github, store, logs, analyse };
}

const accepted = [
  "https://github.com/owner/repo",
  "https://github.com/owner/repo.git",
  "https://github.com/owner/repo/",
  "https://github.com/owner/repo/tree/main",
  "https://github.com/owner/repo/tree/feature/with/slashes",
  "https://www.github.com/owner/repo",
  "  https://github.com/owner/repo  ",
];

const attacks: Record<string, string> = {
  "metadata IP": "https://169.254.169.254/latest/meta-data",
  "lookalike host": "https://github.com.evil.example/owner/repo",
  "suffix host": "https://evilgithub.com/owner/repo",
  credentials: "https://user:pass@github.com/owner/repo",
  "user only": "https://user@github.com/owner/repo",
  port: "https://github.com:8443/owner/repo",
  "explicit default port": "https://github.com:443/owner/repo",
  "dot-dot path": "https://github.com/owner/repo/../other",
  "encoded dot-dot": "https://github.com/owner/%2e%2e/repo",
  "repo is dot-dot": "https://github.com/owner/..",
  "http scheme": "http://github.com/owner/repo",
  "ssh scheme": "git@github.com:owner/repo.git",
  "file scheme": "file:///etc/passwd",
  "javascript scheme": "javascript:alert(1)",
  "missing repo": "https://github.com/owner",
  "missing owner": "https://github.com/",
  "bare host": "https://github.com",
  "not an url": "not a url",
  empty: "",
  "other page": "https://github.com/owner/repo/issues/1",
  "backslash": "https://github.com/owner\\repo",
  "bad owner chars": "https://github.com/ow_ner/repo",
  "owner too long": `https://github.com/${"a".repeat(40)}/repo`,
  "over 300 chars": `https://github.com/owner/${"r".repeat(300)}`,
};

describe("analyse: repository URL validation (seam 1)", () => {
  it.each(accepted)("lets %s through to the pipeline (not refused)", async (url) => {
    const { analyse } = setup();
    const outcome = await analyse(url);
    expect(outcome.kind).not.toBe("refused");
  });

  it("ends with a failed outcome carrying only the request id for a valid URL until the tour pipeline exists", async () => {
    const { analyse } = setup();
    expect(await analyse("https://github.com/owner/repo")).toEqual({ kind: "failed", requestId: "req-1" });
  });

  it.each(Object.entries(attacks))("refuses %s as invalid_url with no network call", async (_name, url) => {
    const { analyse, github } = setup();
    expect(await analyse(url)).toEqual({ kind: "refused", refusal: { reason: "invalid_url" } });
    expect(github.calls).toEqual([]);
  });

  it("logs one line per analysis without the URL or the IP", async () => {
    const { analyse, logs } = setup();
    await analyse("https://github.com:8443/owner/repo");
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ requestId: "req-1", outcome: "refused", reason: "invalid_url" });
    expect(JSON.stringify(logs[0])).not.toContain("8443");
  });

  it("stores nothing for a refused URL", async () => {
    const { analyse, store } = setup();
    await analyse("https://github.com/owner");
    expect(store.keys()).toEqual([]);
  });
});

describe("loadTour", () => {
  it("returns null for anything invalid or absent, without calling GitHub", async () => {
    const { github } = setup();
    const analyser = createAnalyser({
      github,
      claude: createUnreachableClaude(),
      store: createMemoryStore(),
      config,
      now: () => new Date(),
      log: () => {},
    });
    expect(await analyser.loadTour({ owner: "owner", repo: "repo", sha: "a".repeat(40) })).toBeNull();
    expect(await analyser.loadTour({ owner: "..", repo: "repo", sha: "a".repeat(40) })).toBeNull();
    expect(github.calls).toEqual([]);
  });
});
