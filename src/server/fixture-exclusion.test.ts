import { describe, expect, it } from "vitest";
import { buildNextConfig } from "../../next.config";

const FIXTURE_MODULES = ["@/adapters/fixture-github", "@/adapters/fixture-repos", "@/adapters/scripted-claude"];

describe("build-time exclusion of the test fakes (T9)", () => {
  it("aliases every fixture module to a stub unless the build is made for the fakes", () => {
    const alias = buildNextConfig({}).turbopack?.resolveAlias ?? {};
    for (const specifier of FIXTURE_MODULES) expect(alias[specifier]).toBe("./src/adapters/fakes-excluded.ts");
  });

  it("keeps the real fixtures in a build made with GUIDED_TOUR_FAKES=1 (the e2e build)", () => {
    expect(buildNextConfig({ GUIDED_TOUR_FAKES: "1" }).turbopack?.resolveAlias ?? {}).toEqual({});
  });
});
