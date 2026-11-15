import { describe, expect, it } from "vitest";
import { config } from "@/config";
import { createFixtureGitHub } from "@/adapters/fixture-github";
import { createScriptedClaude, ok, tourOf } from "@/adapters/scripted-claude";
import { buildTarball, tourEntries } from "../test/fixtures/archives";
import { CONFIRM_FLAG, main } from "./main";
import repos from "./repos.json";
import { formatReport, runEvaluation, type ReferenceRepository } from "./run-eval";

const PINNED = "abcdefabcdefabcdefabcdefabcdefabcdefabcd";

const reference: ReferenceRepository = {
  repo: "fx/one",
  sha: PINNED,
  estimatedCostUsd: 0.01,
  keyFiles: ["src/index.ts", "src/render.tsx", "src/store.ts", "src/missing.ts"],
  referenceOrder: ["src/index.ts", "src/store.ts", "src/render.tsx"],
};

const tourSteps = ["src/index.ts", "src/store.ts", "src/render.tsx", "src/components/button.tsx", "src/types.ts"];

function setup() {
  // The fixture's own HEAD is a different SHA: only the pin can make the run use PINNED.
  const github = createFixtureGitHub({ "fx/one": { archive: () => buildTarball(tourEntries()) }, "fx/two": { archive: () => buildTarball(tourEntries()) } });
  const claude = createScriptedClaude({ sonnet: () => ok(tourOf(tourSteps.map((path) => ({ path })))) });
  return { github, claude };
}

describe("evaluation runner (seam 1: createAnalyser(...).analyse)", () => {
  it("analyses exactly the pinned SHA and scores the tour against the reference", async () => {
    const { github, claude } = setup();
    const { results, totals } = await runEvaluation({ repositories: [reference], github, claude, config, maxTotalUsd: 1 });

    expect(github.calls).toContain(`openArchive fx/one@${PINNED}`);
    expect(github.calls.filter((c) => c.startsWith("openArchive"))).toHaveLength(1);
    const [r] = results;
    expect(r.outcome).toBe("tour");
    expect(r.sha).toBe(PINNED);
    // Hand-computed: 3 of 4 key files visited; shared files in reference order -> agreement 1;
    // quality (0.75 + 1) / 2; 5 of 5 paths valid.
    expect(r.score.validity).toBe(1);
    expect(r.score.recall).toBeCloseTo(0.75, 10);
    expect(r.score.order).toBe(1);
    expect(r.score.quality).toBeCloseTo(0.875, 10);
    // Measured cost, default scripted usage 1000 in / 200 out per call: one Haiku batch
    // (1000 * 0.1 + 200 * 0.5) / 1e6 = 0.0002 and one Sonnet call (1000 * 2 + 200 * 10) / 1e6 = 0.004.
    expect(r.costUsd).toBeCloseTo(0.0042, 6);
    expect(totals.costUsd).toBeCloseTo(0.0042, 6);
    expect(totals.quality).toBeCloseTo(0.875, 10);
  });

  it("scores a repository without a tour as 0 instead of hiding it", async () => {
    const { github, claude } = setup();
    const missing = { ...reference, repo: "fx/missing" };
    const { results, totals } = await runEvaluation({ repositories: [reference, missing], github, claude, config, maxTotalUsd: 1 });
    expect(results[1].outcome).toBe("refused: not_found");
    expect(results[1].score.quality).toBe(0);
    expect(totals.quality).toBeCloseTo(0.875 / 2, 10);
  });

  it("does not start a repository once the spend limit is reached", async () => {
    const { github, claude } = setup();
    const second = { ...reference, repo: "fx/two" };
    const { results, stoppedEarly } = await runEvaluation({ repositories: [reference, second], github, claude, config, maxTotalUsd: 0.001 });
    expect(results.map((r) => r.repo)).toEqual(["fx/one"]);
    expect(stoppedEarly).toBe(true);
  });

  it("keeps the ticket 05 cost controls: a too expensive repository is refused before any model call", async () => {
    const { github, claude } = setup();
    const tight = { ...config, limits: { ...config.limits, costPerAnalysisUsd: 0.0001 } };
    const { results } = await runEvaluation({ repositories: [reference], github, claude, config: tight, maxTotalUsd: 1 });
    expect(results[0].outcome).toBe("refused: too_expensive");
    expect(results[0].estimatedCostUsd).toBeGreaterThan(0.0001);
    expect(results[0].costUsd).toBe(0);
    expect(claude.requests).toHaveLength(0);
  });

  it("prints a report row per repository with validity, quality and cost, and no environment data", async () => {
    const { github, claude } = setup();
    const report = await runEvaluation({ repositories: [reference], github, claude, config, maxTotalUsd: 1 });
    const text = formatReport(report);
    expect(text).toContain("fx/one");
    expect(text).toContain("100%"); // validity
    expect(text).toContain("88%"); // quality 0.875
    expect(text).toContain("$0.004");
    expect(text).toContain("TOTAL");
  });
});

describe("evaluation command", () => {
  const run = async (argv: string[], env: Record<string, string | undefined>, makeAdapters?: Parameters<typeof main>[0]["makeAdapters"]) => {
    const lines: string[] = [];
    const code = await main({ argv, env, print: (t) => lines.push(t), repositories: [reference], makeAdapters });
    return { code, out: lines.join("\n"), lines };
  };

  it("prints the estimated total cost, then refuses to start without the confirmation flag", async () => {
    let built = false;
    const { code, lines } = await run([], { ANTHROPIC_API_KEY: "k" }, () => {
      built = true;
      return null;
    });
    expect(code).toBe(1);
    expect(built).toBe(false);
    expect(lines[1]).toContain("Estimated total cost: about $0.01");
    expect(lines.at(-1)).toContain(CONFIRM_FLAG);
  });

  it("refuses to start without an API key and never echoes the environment", async () => {
    const { code, out } = await run([CONFIRM_FLAG], {});
    expect(code).toBe(1);
    expect(out).toContain("ANTHROPIC_API_KEY is not set");
  });

  it("runs with the flag and leaks no secret into the report", async () => {
    const secret = "secret-value-that-must-not-appear";
    const { github, claude } = setup();
    const { code, out } = await run([CONFIRM_FLAG], { ANTHROPIC_API_KEY: secret, GITHUB_TOKEN: secret }, () => ({ github, claude }));
    expect(code).toBe(0);
    expect(out).toContain("fx/one");
    expect(out).not.toContain(secret);
  });
});

describe("reference set (eval/repos.json)", () => {
  it("lists 3 to 5 repositories, each pinned to a full SHA, with key files and an order drawn from them", () => {
    expect(repos.repositories.length).toBeGreaterThanOrEqual(3);
    expect(repos.repositories.length).toBeLessThanOrEqual(5);
    for (const r of repos.repositories) {
      expect(r.sha).toMatch(/^[0-9a-f]{40}$/);
      expect(r.keyFiles.length).toBeGreaterThan(0);
      expect(new Set(r.keyFiles).size).toBe(r.keyFiles.length);
      expect(r.referenceOrder.length).toBeGreaterThanOrEqual(2);
      for (const f of r.referenceOrder) expect(r.keyFiles).toContain(f);
    }
  });
});
