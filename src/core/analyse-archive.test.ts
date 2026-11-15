import { describe, expect, it } from "vitest";
import { config, type AnalysisConfig } from "@/config";
import { createAnalyser } from "@/core/analyser";
import { createFixtureGitHub, createUnreachableClaude, type FixtureRepo } from "@/adapters/fixture-github";
import { createMemoryStore } from "@/adapters/memory-store";
import type { LogLine, ProgressEvent } from "@/core/types";
import { buildTarball, entry, gzipBomb, manySourceFiles, MINIFIED, TOP, validEntries, type FixtureEntry } from "../../test/fixtures/archives";

const URL = "https://github.com/owner/repo";

function setup(repo: FixtureRepo, overrides: Partial<AnalysisConfig["limits"]> = {}) {
  const github = createFixtureGitHub({ "owner/repo": repo });
  const logs: LogLine[] = [];
  const claudeCalls: unknown[] = [];
  const analyser = createAnalyser({
    github,
    claude: {
      async complete(req) {
        claudeCalls.push(req);
        return createUnreachableClaude().complete();
      },
    },
    store: createMemoryStore(),
    config: { ...config, limits: { ...config.limits, ...overrides } },
    now: () => new Date("2026-11-15T10:00:00Z"),
    log: (l) => logs.push(l),
  });
  const stages: ProgressEvent[] = [];
  const analyse = () => analyser.analyse({ repoUrl: URL, clientIp: null, requestId: "req-1", onProgress: (e) => stages.push(e) });
  return { github, logs, claudeCalls, stages, analyse };
}

const archiveOf = (entries: FixtureEntry[]) => () => buildTarball(entries);

describe("analyse: resolving the repository (seam 1)", () => {
  it("refuses a missing repository as not_found without downloading", async () => {
    const github = createFixtureGitHub({});
    const analyser = createAnalyser({ github, claude: createUnreachableClaude(), store: createMemoryStore(), config, now: () => new Date(), log: () => {} });
    expect(await analyser.analyse({ repoUrl: URL, clientIp: null, requestId: "r" })).toEqual({ kind: "refused", refusal: { reason: "not_found" } });
    expect(github.calls.some((c) => c.startsWith("openArchive"))).toBe(false);
  });

  it("refuses a private repository exactly like a missing one, without downloading", async () => {
    const { analyse, github } = setup({ private: true, archive: archiveOf(validEntries()) });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "not_found" } });
    expect(github.calls.some((c) => c.startsWith("openArchive"))).toBe(false);
  });

  it("refuses a repository whose metadata size is over the limit as too_large without downloading", async () => {
    const { analyse, github } = setup({ sizeKb: config.limits.repoSizeKb + 1, archive: archiveOf(validEntries()) });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "too_large" } });
    expect(github.calls.some((c) => c.startsWith("openArchive"))).toBe(false);
  });

  it("downloads the archive once, from the resolved commit, and reports the stages in order", async () => {
    const { analyse, github, stages, logs } = setup({ sha: "a".repeat(40), archive: archiveOf(validEntries()) });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" }); // no model is reachable here
    expect(github.calls.filter((c) => c.startsWith("openArchive"))).toEqual([`openArchive owner/repo@${"a".repeat(40)}`]);
    expect(stages.slice(0, 2)).toEqual([{ stage: "downloading" }, { stage: "reading_structure" }]);
    expect(logs[0]).toMatchObject({ sourceFiles: 4 });
  });

  it("ends in failed with a category-only log line when GitHub fails upstream", async () => {
    for (const failAt of ["getRepository", "resolveCommit", "openArchive"] as const) {
      const { analyse, logs } = setup({ failAt, archive: archiveOf(validEntries()) });
      expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ outcome: "failed", reason: "upstream_error" });
    }
  });

  it("ends in failed when the archive is not a tarball", async () => {
    const { analyse, logs } = setup({ archive: () => Buffer.from("not a gzip at all") });
    expect(await analyse()).toEqual({ kind: "failed", requestId: "req-1" });
    expect(logs[0]).toMatchObject({ reason: "unreadable_archive" });
  });
});

describe("analyse: refusals decided from the archive (seam 1)", () => {
  it("refuses a repository without src/, app/ or lib/ as no_source_roots", async () => {
    const { analyse, claudeCalls } = setup({ archive: archiveOf([entry("package.json", "{}"), entry("README.md"), entry("scripts/build.ts")]) });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "no_source_roots" } });
    expect(claudeCalls).toEqual([]);
  });

  it("refuses roots with only non-TypeScript files as not_typescript", async () => {
    const { analyse, claudeCalls } = setup({ archive: archiveOf([entry("src/main.py", "print(1)"), entry("lib/helper.rb", "puts 1")]) });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "not_typescript" } });
    expect(claudeCalls).toEqual([]);
  });

  it("refuses 200 source files + 1 as too_many_files with the real count, and accepts exactly 200", async () => {
    const over = setup({ archive: archiveOf(manySourceFiles(201)) });
    expect(await over.analyse()).toEqual({ kind: "refused", refusal: { reason: "too_many_files", count: 201 } });
    const exact = setup({ archive: archiveOf(manySourceFiles(200)) });
    expect((await exact.analyse()).kind).toBe("failed"); // passed the archive stage
    expect(exact.logs[0]).toMatchObject({ sourceFiles: 200 });
  });

  it("counts only real source files under the three roots", async () => {
    const noise = [
      "node_modules/pkg/index.js", "src/node_modules/pkg/index.js", "dist/index.js", "src/dist/a.js", "src/build/a.js", "src/out/a.js",
      "src/.next/a.js", "src/coverage/a.js", "src/vendor/a.js", "src/types.d.ts", "src/a.test.ts", "src/a.spec.tsx", "src/__tests__/a.ts",
      "src/a.min.js", "src/a.generated.ts", "src/a.gen.ts", "src/pnpm-lock.yaml", "src/README.md", "test/a.ts", "packages/x/src/a.ts", "scripts/a.ts",
    ].map((p) => entry(p));
    const kept = ["src/a.ts", "src/b.tsx", "app/c.mts", "lib/d.cts", "lib/e.js", "src/f.jsx", "src/g.mjs", "src/h.cjs", "src/deep/dir/i.ts"].map((p) => entry(p));
    const { analyse, logs } = setup({
      archive: archiveOf([...noise, ...kept, entry("src/big.ts", "x".repeat(128 * 1024 + 1)), entry("src/ok-size.ts", "x".repeat(128 * 1024)), entry("src/min.ts", MINIFIED)]),
    });
    await analyse();
    expect(logs[0]).toMatchObject({ sourceFiles: kept.length + 1 }); // ok-size.ts is exactly at the cap
  });
});

describe("analyse: archive limits abort with too_large (seam 1, T3)", () => {
  it("refuses on the announced Content-Length without reading the body", async () => {
    const { analyse, github } = setup({ archive: archiveOf(validEntries()), contentLength: config.limits.archiveCompressedBytes + 1 });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "too_large" } });
    expect(github.bytesServed()).toBe(0);
  });

  it("refuses when the compressed bytes read exceed the limit although no length was announced", async () => {
    const { analyse, github } = setup({ archive: archiveOf(validEntries()), contentLength: null, chunkBytes: 64 }, { archiveCompressedBytes: 200 });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "too_large" } });
    expect(github.bytesServed()).toBeLessThan(400); // stopped at the first breach, did not drain the rest
  });

  it("aborts a gzip bomb at the uncompressed limit", async () => {
    const bomb = gzipBomb(config.limits.archiveUncompressedBytes / 1024 / 1024 + 1);
    expect(bomb.byteLength).toBeLessThan(1024 * 1024);
    const { analyse } = setup({ archive: () => bomb });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "too_large" } });
  });

  it("refuses over 20,000 entries", async () => {
    const { analyse } = setup({ archive: archiveOf(manySourceFiles(30)) }, { archiveEntries: 20 });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "too_large" } });
  });

  it("refuses when total source bytes exceed 1.5 MB", async () => {
    const files = Array.from({ length: 13 }, (_, i) => entry(`src/f${i}.ts`, "x".repeat(120 * 1024))); // 1.56 MB
    const { analyse } = setup({ archive: archiveOf(files) });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "too_large" } });
  });

  it("refuses when download and parsing take longer than the time limit", async () => {
    const github = createFixtureGitHub({ "owner/repo": { archive: archiveOf(validEntries()) } });
    const stalled = {
      ...github,
      async openArchive() {
        return { ok: true as const, body: new ReadableStream<Uint8Array>({ start() {} }) }; // never produces a byte
      },
    };
    const analyser = createAnalyser({
      github: stalled,
      claude: createUnreachableClaude(),
      store: createMemoryStore(),
      config: { ...config, limits: { ...config.limits, downloadParseMs: 50 } },
      now: () => new Date(),
      log: () => {},
    });
    expect(await analyser.analyse({ repoUrl: URL, clientIp: null, requestId: "r" })).toEqual({ kind: "refused", refusal: { reason: "too_large" } });
  });
});

describe("analyse: unsafe archive entries (seam 1, T3)", () => {
  it("never lists nor counts traversal, absolute, backslash, symlink and hardlink entries", async () => {
    const { analyse, logs } = setup({
      archive: archiveOf([
        entry("src/good.ts"),
        { name: `${TOP}/src/../../escape.ts`, content: "x" },
        { name: "../../x.ts", content: "x" },
        { name: "/etc/src/abs.ts", content: "x" },
        { name: `${TOP}/src\\win.ts`, content: "x" },
        { name: `${TOP}/src/link.ts`, type: "symlink", linkname: "/etc/passwd" },
        { name: `${TOP}/src/hard.ts`, type: "link", linkname: `${TOP}/src/good.ts` },
      ]),
    });
    await analyse();
    expect(logs[0]).toMatchObject({ sourceFiles: 1 });
  });

  it("does not let an unsafe entry stand in for a source root", async () => {
    const { analyse } = setup({ archive: archiveOf([entry("README.md"), { name: "../../src/x.ts", content: "x" }, { name: `${TOP}/src`, type: "symlink", linkname: "/" }]) });
    expect(await analyse()).toEqual({ kind: "refused", refusal: { reason: "no_source_roots" } });
  });
});
