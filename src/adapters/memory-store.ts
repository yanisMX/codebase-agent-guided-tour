import type { KeyValueStore } from "@/core/types";

/** In-memory KeyValueStore with an injectable clock (tests, local dev, e2e mode). */
export function createMemoryStore(now: () => Date = () => new Date()): KeyValueStore & { keys(): string[] } {
  const map = new Map<string, { value: string; expiresAt: number }>();
  const live = (key: string) => {
    const entry = map.get(key);
    if (entry && entry.expiresAt <= now().getTime()) {
      map.delete(key);
      return undefined;
    }
    return entry;
  };
  const expiry = (ttlSeconds: number) => now().getTime() + ttlSeconds * 1000;
  return {
    async get(key) {
      return live(key)?.value ?? null;
    },
    async set(key, value, ttlSeconds) {
      map.set(key, { value, expiresAt: expiry(ttlSeconds) });
    },
    async setIfAbsent(key, value, ttlSeconds) {
      if (live(key)) return false;
      map.set(key, { value, expiresAt: expiry(ttlSeconds) });
      return true;
    },
    async incr(key, ttlSeconds) {
      const entry = live(key);
      if (!entry) {
        map.set(key, { value: "1", expiresAt: expiry(ttlSeconds) });
        return 1;
      }
      const next = Number(entry.value) + 1;
      entry.value = String(next);
      return next;
    },
    async del(key) {
      map.delete(key);
    },
    keys() {
      return [...map.keys()].filter((k) => live(k));
    },
  };
}
