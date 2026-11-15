import type { NextConfig } from "next";

/**
 * T9: the fixture adapters and the scripted model are only wired when GUIDED_TOUR_FAKES=1, through a
 * dynamic import. A dynamic import still makes the bundler emit them as server chunks and trace them
 * into the function, so unless the build itself is made for the fakes (Playwright builds with the
 * flag) they are aliased to a stub that throws: the production function does not contain them.
 */
export function buildNextConfig(env: Record<string, string | undefined>): NextConfig {
  const forFakes = env.GUIDED_TOUR_FAKES === "1";
  const stub = "./src/adapters/fakes-excluded.ts";
  return {
    poweredByHeader: false,
    turbopack: {
      resolveAlias: forFakes
        ? {}
        : { "@/adapters/fixture-github": stub, "@/adapters/fixture-repos": stub, "@/adapters/scripted-claude": stub },
    },
  };
}

export default buildNextConfig(process.env);
