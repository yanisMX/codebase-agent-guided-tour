import { createHmac } from "node:crypto";
import type { AnalysisConfig } from "@/config";
import type { KeyValueStore } from "@/core/types";

/**
 * Limits gate (T6, T10): burst limit, daily per-IP limit and global daily cap, over atomic counters.
 * The client IP is stored only as an HMAC with the server salt; nothing here logs it.
 */

type Refusal = { reason: "rate_limited" | "at_capacity"; retryAt: string };

const DAY_MS = 86_400_000;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10).replaceAll("-", "");
const nextMidnight = (ms: number) => (Math.floor(ms / DAY_MS) + 1) * DAY_MS;

export type LimitsGate = {
  /** Step 1: count this request against the burst window. `null` when allowed. */
  burst(): Promise<Refusal | null>;
  /** Step 4: read the daily counters without changing them. */
  peekDaily(): Promise<Refusal | null>;
  /** Step 8: take one daily IP slot and one global slot; `null` when both were still free. */
  consumeDaily(): Promise<Refusal | null>;
};

/**
 * `clientIp` null on a non-Vercel run (local, e2e) skips the per-IP limits; the global cap still applies.
 * On Vercel (`onVercel`) a missing IP is one shared "unknown" bucket, so the limits cannot be skipped
 * by stripping the header (T6). Returns `null` when a key is needed but no salt is configured.
 */
export function createLimitsGate(args: {
  store: KeyValueStore;
  config: AnalysisConfig;
  now: () => Date;
  clientIp: string | null;
  onVercel?: boolean;
  salt: string | undefined;
}): LimitsGate | null {
  const { store, config, now, salt } = args;
  const clientIp = args.clientIp ?? (args.onVercel ? "unknown" : null);
  if (clientIp !== null && !salt) return null;
  const ipHash = clientIp === null ? null : createHmac("sha256", salt as string).update(clientIp).digest("hex");
  const { limits, ttl } = config;
  const windowMs = ttl.burstSeconds * 1000;
  const keys = () => {
    const ms = now().getTime();
    const day = dayKey(ms);
    return {
      ms,
      burst: `rl:burst:${ipHash}:${Math.floor(ms / windowMs)}`,
      ip: `rl:day:${ipHash}:${day}`,
      cap: `cap:day:${day}`,
      ipTtl: Math.ceil((nextMidnight(ms) - ms) / 1000) + ttl.dayCounterGraceSeconds,
    };
  };
  const tomorrow = (ms: number) => new Date(nextMidnight(ms)).toISOString();
  return {
    async burst() {
      if (ipHash === null) return null;
      const k = keys();
      const count = await store.incr(k.burst, ttl.burstSeconds);
      return count > limits.burstPerIpPer10Min
        ? { reason: "rate_limited", retryAt: new Date((Math.floor(k.ms / windowMs) + 1) * windowMs).toISOString() }
        : null;
    },
    async peekDaily() {
      const k = keys();
      if (ipHash !== null && Number((await store.get(k.ip)) ?? 0) >= limits.analysesPerIpPerDay) return { reason: "rate_limited", retryAt: tomorrow(k.ms) };
      if (Number((await store.get(k.cap)) ?? 0) >= limits.globalAnalysesPerDay) return { reason: "at_capacity", retryAt: tomorrow(k.ms) };
      return null;
    },
    async consumeDaily() {
      const k = keys();
      const ipCount = ipHash === null ? 0 : await store.incr(k.ip, k.ipTtl);
      // An IP already over its limit takes no global slot: it is refused and would never give it back.
      if (ipCount > limits.analysesPerIpPerDay) return { reason: "rate_limited", retryAt: tomorrow(k.ms) };
      const capCount = await store.incr(k.cap, ttl.capSeconds);
      if (capCount > limits.globalAnalysesPerDay) return { reason: "at_capacity", retryAt: tomorrow(k.ms) };
      return null;
    },
  };
}
