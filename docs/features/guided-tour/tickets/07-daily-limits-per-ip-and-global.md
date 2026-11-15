# 07: Daily limits per IP and globally, with a clear retry time

Status: in-progress
Blocked by: 04
Spec stories: 10, 31

## What to build
The analysis core limits uncached analyses to 10 per IP per UTC day and 10 in total per UTC day, and limits any request to 30 per IP per 10 minutes. The daily slots are checked before the download and consumed just before the first model call, so refused repositories and cache hits cost the Contributor nothing. A Contributor over a limit sees "You've reached today's limit" with the local time and relative time when they can try again; a cached repository still opens.

## Acceptance criteria
- [ ] The 11th uncached analysis from one IP in a UTC day is refused as `rate_limited` with `retryAt` equal to the next UTC midnight, and no model is called (AC 12, T6).
- [ ] When 10 analyses have run globally today, the next uncached one is refused as `at_capacity` with no model call (T6).
- [ ] A 31st request from one IP within 10 minutes is refused before any GitHub call (T6).
- [ ] Cache hits and refusals (not found, too many files, too expensive) do not consume a daily slot (spec limits).
- [ ] Two concurrent requests racing for the last slot: one proceeds, the other is refused before any model call (T6).
- [ ] The client IP comes only from `x-vercel-forwarded-for`; a client-sent `X-Forwarded-For` or `X-Real-IP` cannot change the key (T6).
- [ ] The store holds only the HMAC of the IP, never the raw IP; every `rl:` key has a TTL of at most 25 hours; no log line contains the IP or its hash (T10).
- [ ] Playwright: the rate-limited refusal shows the retry time in text and the field stays editable.

## Seams under test
Seam 1 (analysis core with in-memory store, fake clock, given client IPs); seam 2 for the refusal message.

## Notes

Branch: `ticket/07-daily-limits-per-ip-and-global` (worktree branch `worktree-agent-a5a26438265c03723` was the starting point), main merged in for the $0.30 budget.

Built: `src/core/limits.ts` (limits gate: burst, peek, consume over `store.incr`/`get`), wired in `src/core/analyser.ts` at three marked steps (step 1 burst right after URL validation, step 4 peek after the cache lookup, step 8 consume right after the cost pre-check, inside `analyseHeld`). `AnalyserDeps.ipHashSalt`, `resolveIpHashSalt` in the composition root, `describeRetry` (`src/web/retry-time.ts`), refusal copy for `rate_limited` / `at_capacity` in `refusal-alert.tsx`, `retryAt` passed through `url-form.tsx`. Tests: `src/core/daily-limits.test.ts` (seam 1), `e2e/limits.spec.ts` (seam 2), composition-root and retry-time unit tests. `.env.example` documents `IP_HASH_SALT`.

Decisions:
- Keys as in the architecture: `rl:burst:<hmac>:<bucket>` (600 s), `rl:day:<hmac>:<YYYYMMDD>` (until next UTC midnight + 1 h, at most 25 h), `cap:day:<YYYYMMDD>` (48 h, holds no personal data; config `ttl.dayCounterGraceSeconds`, `ttl.capSeconds`). `retryAt` of a burst refusal is the end of the 10-minute window.
- Missing salt with a client IP: `failed` (log reason `ip_hash_salt_missing`) before any GitHub call or store write. Salt rule: `IP_HASH_SALT` if set; fixed dev salt when `GUIDED_TOUR_FAKES=1` or `VERCEL_ENV` is unset; otherwise none (fail closed).
- No client IP (header absent, so not on Vercel): per-IP limits skipped, global cap still applies. Vercel always sets `x-vercel-forwarded-for`, so this only happens locally and in e2e.
- Race at the consume step: both counters are incremented; if either goes over, the request is refused as `rate_limited` / `at_capacity`. The over-limit increment is not given back (a refused racer may waste the other counter's slot; negligible).
- E2E server (fakes mode only) lifts `globalAnalysesPerDay` to 100,000 so the shared in-memory store never starves other tests; per-IP and burst stay real. The `at_capacity` landing test serves the refusal line with `page.route` (seam 2 for the message), the real cap is covered at seam 1.
- Existing `tour.test.ts` assertions "caches nothing" now filter `tour:` keys, since a consumed slot legitimately writes `cap:day:`.
- Memory store gained `ttlSecondsLeft(key)` (test support).
- The IP is never logged; a test checks the log lines for the IP and its hash.

Follow-ups:
- Atomic increments with TTL on real Upstash are not exercised (tests use the memory store); the Upstash store's `incr` already existed (ticket 04).
- `retryAt` copy for a burst refusal reuses the daily wording ("10 new tours a day"); acceptable for a rare case.
