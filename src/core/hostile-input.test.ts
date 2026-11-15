import { describe, expect, it } from "vitest";
import { config } from "@/config";
import { createAnalyser } from "@/core/analyser";
import { createFixtureGitHub } from "@/adapters/fixture-github";
import { createMemoryStore } from "@/adapters/memory-store";
import { createScriptedClaude } from "@/adapters/scripted-claude";
import { buildTarball, entry, TOP } from "../../test/fixtures/archives";

describe("analyse: hostile source text (seam 1, T11)", () => {
  it("reads the import structure of 128 KB files of unterminated imports in well under a second", async () => {
    // `import x ` repeated with no `;`, quote or backtick: the worst case for a backtracking import pattern.
    const hostile = "import x ".repeat(Math.floor((128 * 1024) / 9));
    const entries = ["a", "b", "c"].map((name) => ({ name: `${TOP}/src/${name}.ts`, content: hostile }));
    const github = createFixtureGitHub({ "owner/repo": { sha: "a".repeat(40), archive: () => buildTarball([...entries, entry("package.json", "{}")]) } });
    const analyser = createAnalyser({ github, claude: createScriptedClaude(), store: createMemoryStore(), config, now: () => new Date(), log: () => {} });
    const started = performance.now();
    await analyser.analyse({ repoUrl: "https://github.com/owner/repo", clientIp: null, requestId: "r" });
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("reads 1.5 MB of `import` followed by long whitespace runs in well under a second", async () => {
    // `import` + 990 spaces, no `from`: each start position makes the lexer scan the whole bounded gap.
    const unit = "import" + " ".repeat(990);
    const perFile = Math.floor(config.limits.bytesPerSourceFile / unit.length) * unit.length;
    const files = Math.floor(config.limits.totalSourceBytes / perFile);
    const entries = Array.from({ length: files }, (_, i) => ({ name: `${TOP}/src/f${i}.ts`, content: unit.repeat(perFile / unit.length) }));
    const github = createFixtureGitHub({ "owner/repo": { sha: "a".repeat(40), archive: () => buildTarball([...entries, entry("package.json", "{}")]) } });
    const analyser = createAnalyser({ github, claude: createScriptedClaude(), store: createMemoryStore(), config, now: () => new Date(), log: () => {} });
    const started = performance.now();
    const outcome = await analyser.analyse({ repoUrl: "https://github.com/owner/repo", clientIp: null, requestId: "r" });
    const elapsed = performance.now() - started;
    // The archive must get past the size limits, or the lexer is never reached.
    expect(outcome).not.toMatchObject({ kind: "refused", refusal: { reason: "too_large" } });
    expect(elapsed).toBeLessThan(1000);
  });
});
