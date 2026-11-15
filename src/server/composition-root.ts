import "server-only";
import { config } from "@/config";
import { createAnalyser } from "@/core/analyser";
import type { Analyser, ClaudePort } from "@/core/types";
import { createMemoryStore } from "@/adapters/memory-store";
import { createGitHubAdapter } from "@/adapters/github";

type Env = Record<string, string | undefined>;

/** T9: test fakes must never be reachable in production. */
export function assertFakesAllowed(env: Env): void {
  if (env.GUIDED_TOUR_FAKES === "1" && env.VERCEL_ENV === "production") {
    throw new Error("GUIDED_TOUR_FAKES=1 is not allowed when VERCEL_ENV is production");
  }
}

/** Until the real Claude adapter (ticket 05) exists no model is reachable. */
const unreachableClaude: ClaudePort = {
  async complete() {
    return { ok: false, error: "upstream" };
  },
};

/**
 * The only module that reads secrets (T5): ANTHROPIC_API_KEY, GITHUB_TOKEN, IP_HASH_SALT and the
 * Upstash variables. GITHUB_TOKEN is optional. The Claude and Upstash adapters arrive with later
 * tickets; each reads its variables here and nowhere else.
 *
 * The fixture adapters are loaded with a dynamic import behind the flag, so they are not part of the
 * production code path (T9).
 */
async function build(env: Env): Promise<Analyser> {
  assertFakesAllowed(env);
  const now = () => new Date();
  const log = (line: object) => console.log(JSON.stringify(line));
  if (env.GUIDED_TOUR_FAKES === "1") {
    const [{ createFixtureGitHub }, { e2eFixtureRepos }] = await Promise.all([
      import("@/adapters/fixture-github"),
      import("@/adapters/fixture-repos"),
    ]);
    return createAnalyser({ github: createFixtureGitHub(e2eFixtureRepos()), claude: unreachableClaude, store: createMemoryStore(now), config, now, log });
  }
  return createAnalyser({
    github: createGitHubAdapter({ fetch, token: env.GITHUB_TOKEN || undefined, config }),
    claude: unreachableClaude,
    store: createMemoryStore(now),
    config,
    now,
    log,
  });
}

let instance: Promise<Analyser> | undefined;

export function getAnalyser(): Promise<Analyser> {
  instance ??= build(process.env);
  return instance;
}
