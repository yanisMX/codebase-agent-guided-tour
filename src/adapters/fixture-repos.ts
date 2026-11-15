import type { FixtureRepo } from "@/adapters/fixture-github";
import { buildTarball, entry, hostilePathEntries, injectionEntries, manySourceFiles, readingEntries, tourEntries, validEntries } from "../../test/fixtures/archives";

/**
 * The repositories the fixture GitHub serves in e2e mode (GUIDED_TOUR_FAKES=1). Keys are lowercase
 * `owner/repo`. Loaded only through a dynamic import, never in production (T9).
 */
export function e2eFixtureRepos(): Record<string, FixtureRepo> {
  return {
    "fixtures/valid": { archive: () => buildTarball(tourEntries()) },
    "fixtures/reading": { archive: () => buildTarball(readingEntries()) },
    "fixtures/bad-model": { archive: () => buildTarball(tourEntries()) },
    "fixtures/injection": { archive: () => buildTarball(injectionEntries()) },
    "fixtures/hostile-path": { archive: () => buildTarball(hostilePathEntries()) },
    "fixtures/private": { private: true, archive: () => buildTarball(validEntries()) },
    "fixtures/no-roots": { archive: () => buildTarball([entry("package.json", "{}"), entry("README.md")]) },
    "fixtures/python": { archive: () => buildTarball([entry("src/main.py", "print(1)")]) },
    "fixtures/too-many": { archive: () => buildTarball(manySourceFiles(201)) },
    "fixtures/too-big": { sizeKb: 300_000, archive: () => buildTarball(validEntries()) },
    // Scripted timing (see e2eModel): progress with a growing count, a stall, and a failure that heals.
    "fixtures/slow": { freshShaPerResolve: true, archive: () => buildTarball([tourEntries()[0], ...manySourceFiles(60)]) },
    "fixtures/stalled": { freshShaPerResolve: true, archive: () => buildTarball([tourEntries()[0], ...manySourceFiles(30)]) },
    // Cache and in-flight sharing: one repository cached before the test, one analysed after the tab is gone.
    "fixtures/cached": { archive: () => buildTarball(tourEntries()) },
    "fixtures/abandoned": { archive: () => buildTarball([tourEntries()[0], ...manySourceFiles(30)]) },
    // Daily limits: every analysis of `fresh` is uncached; `limit-cached` has one fixed commit.
    "fixtures/fresh": { freshShaPerResolve: true, archive: () => buildTarball(tourEntries()) },
    "fixtures/limit-cached": { archive: () => buildTarball(tourEntries()) },
    "fixtures/flaky": { failAt: "getRepository", failTimes: 1, archive: () => buildTarball(tourEntries()) },
    "fixtures/github-down": { failAt: "getRepository" },
  };
}
