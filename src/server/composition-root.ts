import "server-only";
import { config } from "@/config";
import { createAnalyser } from "@/core/analyser";
import type { Analyser, GitHubPort } from "@/core/types";
import { createMemoryStore } from "@/adapters/memory-store";
import { createFixtureGitHub, createUnreachableClaude } from "@/adapters/fixture-github";

type Env = Record<string, string | undefined>;

/** T9: test fakes must never be reachable in production. */
export function assertFakesAllowed(env: Env): void {
  if (env.GUIDED_TOUR_FAKES === "1" && env.VERCEL_ENV === "production") {
    throw new Error("GUIDED_TOUR_FAKES=1 is not allowed when VERCEL_ENV is production");
  }
}

/**
 * The only module that reads secrets (T5): ANTHROPIC_API_KEY, GITHUB_TOKEN, IP_HASH_SALT and the
 * Upstash variables. Ticket 02 builds the analyser with in-memory/unreachable adapters because the
 * real GitHub, Claude and Upstash adapters arrive with tickets 03, 04 and 06; each of those tickets
 * reads its variables here and nowhere else.
 */
function build(env: Env): Analyser {
  assertFakesAllowed(env);
  const now = () => new Date();
  const unavailableGitHub: GitHubPort = {
    async getRepository() {
      return { ok: false, error: "upstream_error" };
    },
    async resolveCommit() {
      return { ok: false, error: "upstream_error" };
    },
    async openArchive() {
      return { ok: false, error: "upstream_error" };
    },
  };
  return createAnalyser({
    github: env.GUIDED_TOUR_FAKES === "1" ? createFixtureGitHub() : unavailableGitHub,
    claude: createUnreachableClaude(),
    store: createMemoryStore(now),
    config,
    now,
    log: (line) => console.log(JSON.stringify(line)),
  });
}

let instance: Analyser | undefined;

export function getAnalyser(): Analyser {
  instance ??= build(process.env);
  return instance;
}
