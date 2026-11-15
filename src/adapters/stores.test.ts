import { describe, expect, it } from "vitest";
import { createUpstashStore, type RedisLike } from "@/adapters/upstash-store";
import { createStore } from "@/server/composition-root";

/** A stand-in for the Upstash REST client (the system boundary), recording the commands it receives. */
function fakeRedis() {
  const data = new Map<string, string>();
  const calls: unknown[][] = [];
  const redis = {
    async get(key: string) {
      calls.push(["get", key]);
      return data.get(key) ?? null;
    },
    async set(key: string, value: string, options: { ex: number; nx?: boolean }) {
      calls.push(["set", key, options]);
      if (options.nx && data.has(key)) return null;
      data.set(key, value);
      return "OK";
    },
    async incr(key: string) {
      calls.push(["incr", key]);
      const next = Number(data.get(key) ?? 0) + 1;
      data.set(key, String(next));
      return next;
    },
    async del(key: string) {
      calls.push(["del", key]);
      data.delete(key);
      return 1;
    },
  };
  return { redis: redis as unknown as RedisLike, calls };
}

describe("Upstash store (system boundary: the REST client)", () => {
  it("stores a tour under its key with a 30-day expiry and reads the same string back", async () => {
    const { redis, calls } = fakeRedis();
    const store = createUpstashStore(redis);
    await store.set("tour:v1:o/r@sha", '{"a":1}', 30 * 24 * 3600);
    expect(await store.get("tour:v1:o/r@sha")).toBe('{"a":1}');
    expect(calls[0]).toEqual(["set", "tour:v1:o/r@sha", { ex: 2_592_000 }]);
    expect(await store.get("missing")).toBeNull();
  });

  it("setIfAbsent is true once, then false", async () => {
    const { redis, calls } = fakeRedis();
    const store = createUpstashStore(redis);
    expect(await store.setIfAbsent("lock", "a", 300)).toBe(true);
    expect(await store.setIfAbsent("lock", "b", 300)).toBe(false);
    await store.del("lock");
    expect(await store.setIfAbsent("lock", "c", 300)).toBe(true);
  });
});

describe("Upstash counters (system boundary: the REST client)", () => {
  it("creates the counter with its expiry in the same command (SET NX EX) before incrementing, so a failure never leaves a key without a TTL", async () => {
    const { redis, calls } = fakeRedis();
    const store = createUpstashStore(redis);
    expect(await store.incr("n", 600)).toBe(1);
    expect(await store.incr("n", 600)).toBe(2);
    expect(calls).toEqual([
      ["set", "n", { ex: 600, nx: true }],
      ["incr", "n"],
      ["set", "n", { ex: 600, nx: true }],
      ["incr", "n"],
    ]);
  });

  it("never sends a separate EXPIRE, whose failure would leave a counter that never expires", async () => {
    const { redis, calls } = fakeRedis();
    await createUpstashStore(redis).incr("n", 600);
    expect(calls.map((c) => c[0])).not.toContain("expire");
  });
});

describe("composition root store choice", () => {
  const now = () => new Date();

  it("uses the in-memory store when the Upstash variables are absent or incomplete", async () => {
    let created = 0;
    const makeClient = () => {
      created++;
      return fakeRedis().redis;
    };
    for (const env of [{}, { UPSTASH_REDIS_REST_URL: "https://x.upstash.io" }, { UPSTASH_REDIS_REST_TOKEN: "t" }]) {
      const store = createStore(env, now, makeClient);
      await store.set("k", "v", 60);
      expect(await store.get("k")).toBe("v");
    }
    expect(created).toBe(0);
  });

  it("fails closed on Vercel without the Upstash variables: every store call rejects instead of falling back to per-instance memory (T6)", async () => {
    for (const env of [{ VERCEL_ENV: "production" }, { VERCEL_ENV: "preview", UPSTASH_REDIS_REST_URL: "https://x.upstash.io" }]) {
      const store = createStore(env, now, () => fakeRedis().redis);
      await expect(store.get("k")).rejects.toThrow();
      await expect(store.incr("k", 60)).rejects.toThrow();
      await expect(store.set("k", "v", 60)).rejects.toThrow();
      await expect(store.setIfAbsent("k", "v", 60)).rejects.toThrow();
    }
  });

  it("uses Upstash on Vercel when both variables are present", async () => {
    const store = createStore({ VERCEL_ENV: "production", KV_REST_API_URL: "https://kv.upstash.io", KV_REST_API_TOKEN: "t" }, now, () => fakeRedis().redis);
    await store.set("k", "v", 60);
    expect(await store.get("k")).toBe("v");
  });

  it("uses Upstash, created with its URL and token, when both variables are present", async () => {
    const { redis, calls } = fakeRedis();
    const seen: string[][] = [];
    const store = createStore({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "tok" }, now, (url, token) => {
      seen.push([url, token]);
      return redis;
    });
    await store.set("tour:v1:o/r@sha", "{}", 60);
    expect(seen).toEqual([["https://x.upstash.io", "tok"]]);
    expect(calls).toEqual([["set", "tour:v1:o/r@sha", { ex: 60 }]]);
  });

  it("uses the KV_REST_API_* names set by the Vercel Marketplace integration", () => {
    const seen: string[][] = [];
    createStore({ KV_REST_API_URL: "https://kv.upstash.io", KV_REST_API_TOKEN: "kvtok" }, now, (url, token) => {
      seen.push([url, token]);
      return fakeRedis().redis;
    });
    expect(seen).toEqual([["https://kv.upstash.io", "kvtok"]]);
  });
});
