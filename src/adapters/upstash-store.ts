import { Redis } from "@upstash/redis";
import type { KeyValueStore } from "@/core/types";

/** The part of the Upstash client the store uses; tests pass a stand-in at this system boundary. */
export type RedisLike = Pick<Redis, "get" | "set" | "incr" | "expire" | "del">;

export function createUpstashClient(url: string, token: string): RedisLike {
  // Values are strings (tour JSON included): turn off the client's automatic JSON parsing.
  return new Redis({ url, token, automaticDeserialization: false });
}

/** Upstash Redis over REST, the only production store (ADR 0002). */
export function createUpstashStore(redis: RedisLike): KeyValueStore {
  return {
    async get(key) {
      const value = await redis.get(key);
      return typeof value === "string" ? value : null;
    },
    async set(key, value, ttlSeconds) {
      await redis.set(key, value, { ex: ttlSeconds });
    },
    async setIfAbsent(key, value, ttlSeconds) {
      return (await redis.set(key, value, { ex: ttlSeconds, nx: true })) === "OK";
    },
    async incr(key, ttlSeconds) {
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, ttlSeconds);
      return count;
    },
    async del(key) {
      await redis.del(key);
    },
  };
}
