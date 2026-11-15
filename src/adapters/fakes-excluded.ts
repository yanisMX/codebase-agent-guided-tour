/**
 * Stands in for the fixture adapters and the scripted model in a build that is not made for the
 * fakes (T9, see next.config.ts): they are not part of the production function, and asking for them
 * fails loudly instead of serving canned data.
 */
const excluded = (): never => {
  throw new Error("Test fakes are not part of this build");
};

export const createFixtureGitHub = excluded;
export const e2eFixtureRepos = excluded;
export const createScriptedClaude = excluded;
export const e2eModel = excluded;
