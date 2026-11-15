import "server-only";
import { config } from "@/config";
import { createAnalyser } from "@/core/analyser";
import type { Analyser, ClaudePort, KeyValueStore } from "@/core/types";
import { createMemoryStore } from "@/adapters/memory-store";
import { createGitHubAdapter } from "@/adapters/github";
import { createClaudeAdapter } from "@/adapters/claude";
import { createUpstashClient, createUpstashStore, type RedisLike } from "@/adapters/upstash-store";

type Env = Record<string, string | undefined>;

/** T9: test fakes must never be reachable in production. */
export function assertFakesAllowed(env: Env): void {
  if (env.GUIDED_TOUR_FAKES === "1" && env.VERCEL_ENV === "production") {
    throw new Error("GUIDED_TOUR_FAKES=1 is not allowed when VERCEL_ENV is production");
  }
}

/**
 * Salt for the HMAC of client IPs (T10). A fixed dev salt only locally and in e2e mode (no Vercel
 * environment, or fakes on); on Vercel without IP_HASH_SALT there is none, and the core fails closed.
 */
export function resolveIpHashSalt(env: Env): string | undefined {
  if (env.IP_HASH_SALT) return env.IP_HASH_SALT;
  return env.GUIDED_TOUR_FAKES === "1" || !env.VERCEL_ENV ? "dev-only-ip-hash-salt" : undefined;
}

/** Without ANTHROPIC_API_KEY no model is reachable: every analysis of a valid repository fails. */
const unreachableClaude: ClaudePort = {
  async complete() {
    return { ok: false, error: "upstream" };
  },
};

const unavailable = async (): Promise<never> => {
  throw new Error("no shared store configured");
};
const unavailableStore: KeyValueStore = { get: unavailable, set: unavailable, setIfAbsent: unavailable, incr: unavailable, del: unavailable };

/**
 * Upstash Redis when both its variables are set (UPSTASH_REDIS_REST_*, or the KV_REST_API_* names the
 * Vercel Marketplace integration creates); otherwise the in-memory store (local development and
 * e2e mode only). On Vercel without the variables every call fails (fail closed).
 */
export function createStore(env: Env, now: () => Date, makeClient: (url: string, token: string) => RedisLike = createUpstashClient): KeyValueStore {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  if (url && token) return createUpstashStore(makeClient(url, token));
  // On Vercel the memory store would give per-instance limits only: fail closed (T6). The analyser logs `store_error`.
  if (env.VERCEL_ENV) return unavailableStore;
  return createMemoryStore(now);
}

/**
 * The only module that reads secrets (T5): ANTHROPIC_API_KEY, GITHUB_TOKEN, IP_HASH_SALT and the
 * Upstash variables. GITHUB_TOKEN and the Upstash variables are optional; each adapter gets its
 * variables here and reads nothing itself.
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
    const { createScriptedClaude, e2eModel } = await import("@/adapters/scripted-claude");
    return createAnalyser({
      github: createFixtureGitHub(e2eFixtureRepos()),
      claude: createScriptedClaude(e2eModel()),
      store: createMemoryStore(now),
      // The whole e2e suite shares one in-memory store and one clock day: lift the global cap so it
      // never starves unrelated tests. The per-IP and burst limits stay real (the limit tests use a client IP).
      config: { ...config, limits: { ...config.limits, globalAnalysesPerDay: 100_000 } },
      now,
      log,
      ipHashSalt: resolveIpHashSalt(env),
      onVercel: Boolean(env.VERCEL_ENV),
    });
  }
  return createAnalyser({
    github: createGitHubAdapter({ fetch, token: env.GITHUB_TOKEN || undefined, config }),
    claude: env.ANTHROPIC_API_KEY
      ? createClaudeAdapter({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: config.models.sdkMaxRetries })
      : unreachableClaude,
    store: createStore(env, now),
    config,
    now,
    log,
    ipHashSalt: resolveIpHashSalt(env),
    onVercel: Boolean(env.VERCEL_ENV),
  });
}

// On globalThis so the route handler and the tour page share one analyser (and, without Upstash,
// one in-memory store) even when Next bundles them as separate modules.
const slot = globalThis as typeof globalThis & { __guidedTourAnalyser?: Promise<Analyser> };

export function getAnalyser(): Promise<Analyser> {
  slot.__guidedTourAnalyser ??= build(process.env);
  return slot.__guidedTourAnalyser;
}
