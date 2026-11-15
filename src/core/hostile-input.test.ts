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
});
