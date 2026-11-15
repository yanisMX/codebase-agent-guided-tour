# Review 02

Status: clean
Fixed point: 95d6153 (review 01) to 4a95a15

## Standards

**Result:** done

Both blocking Standards findings from review 01 are fixed and tested. Review 01 item 1 is fixed in `composition.ts:322`, `analyser.ts:271` and `summaries.ts:550`; the test at `cost-controls.test.ts:372` was corrected and new tests are at `:381` and `:391`. Item 2 is fixed by `guardStore` in `analyser.ts:164-197`, which sends the failure to `store_error`, and `store-errors.test.ts` covers get, setIfAbsent, set, incr and `loadTour`. Checks: `tsc --noEmit` and `eslint .` are clean, and 219 of 219 tests pass.

**Blocking:** None

**Non-blocking:**
1. `src/adapters/claude.test.ts:19-31`: the new test still passes without the fix. If no signal is passed, `opts.signal.addEventListener` throws a TypeError inside the Promise executor, the adapter catches it and returns `upstream` at once, well under 1000 ms. Fix: assert that the signal is actually aborted, e.g. capture `opts.signal` and check `signal.aborted` after the call. Or have the fake ignore a missing signal and wait on it, so a missing signal makes the test hang or fail.
2. `src/adapters/upstash-store.ts:151-152`: there is a small race. `SET NX` finds a key that is about to expire, the key expires, then `INCR` recreates it with no TTL. Keys carry the day or window, so this leaks a key rather than locking anyone out. It also adds a round trip to every counter call. Fix: one atomic step, such as an `EVAL` script (`INCR`, then `EXPIRE` if the count is 1) or `multi()` with `INCR` and `EXPIRE key ttl NX`.
3. `src/core/analyser.ts:193-196`: the `store_error` log line skips `finish`, so it loses measured usage. If `store.set` (line 280) fails after the model calls, the log has no `costUsd` or token counts, which breaks the "logs measured usage for a failed analysis" rule (`cost-controls.test.ts:372`). The review asked for this to go "through `finish`". Fix: catch `StoreFailure` inside `run`, where `finish` and `measuredNow()` are in scope, or keep the latest measured fields where the outer catch can read them.
4. `src/core/composition.ts:330,345,348,356`: `lastError` has a `"parse"` value that is never assigned, and `= "invalid"` is set in two places that do nothing. The final ternary only exists to translate it back. Fix: type it as `Composition["cause"]` (`let cause: "upstream" | "invalid" = "invalid"`), set it only in the upstream branch, and return `cause` directly.
5. `src/core/analyser.ts:213-214,309`: `run` wraps its whole body in an extra `{ ... }` block. This was left over to keep the diff small, adds nothing, and makes the nesting hard to read. Fix: remove the block and its extra closing brace. Also, `store: store` at line 223 can be written as `store`.
6. `src/core/static-analysis.ts:476`: the `{0,1000}` limit means any import whose specifier list is longer than 1000 characters (a big barrel import) drops out of the graph without warning. No test pins this trade-off. Fix: add a test that documents the limit, or scan linearly with an explicit token loop.

**Worst issue:** the new test for the "AbortSignal bounds the whole Claude call" fix (`claude.test.ts:19`) would pass with the fix removed, so the signal is only protected by a loose `expect.any(AbortSignal)` assertion.

## Spec

**Result:** done
**Coverage:** 17 of 17 acceptance criteria and 34 of 34 stories still hold after the fix round. I read the full diff of the production files (`git diff 95d6153...HEAD`, 8 fix commits plus the cleanup). I did not re-run the suites.

**Blocking:** None.

Regression checks:
- **Refusals (AC1 to AC3, stories 4 to 7):** `analyser.ts` leaves the order and the typed refusals untouched. The new `guardStore` wrapper and `run()` split only change what happens when the store throws.
- **Retry on failure (AC11, story 9):** an upstream Claude error or a store error still returns `kind: "failed"`, so the retry action is unchanged. It is now logged as `upstream_error` or `store_error` instead of `invalid_tour` or nothing.
- **Rate limits (AC12, stories 10 and 31):** `limits.ts:73-77` now skips the global `incr` when the IP is already over its limit. The `rate_limited` and `at_capacity` outcomes and `retryAt` are unchanged. The per-IP limit is still 10 a day.
- **Cost controls (AC13, stories 29 and 30):** the pre-check and the retry gate are unchanged. `composition.ts` still breaks out of the loop on an upstream failure, so no extra model spend. `claude.ts:28` adds `AbortSignal.timeout`, which only lowers the maximum spend and time per call. Haiku failure counting is log-only.
- **Cache and tour rendering (AC7 to AC10, stories 16 and 24):** a cache hit still runs before any lock, download or model call. Only production files were reviewed. Highlighting still returns line-numbered tokens.
- **Secrets and logs (AC14):** the new log fields carry only a category and a count (`haikuUpstreamFailures`). The error object is dropped in `guardStore`.

**Non-blocking:**
1. **Syntax highlighting limit (story 16, AC7).** `highlight.ts:18` leaves lines over 2000 characters uncoloured. Review 01 (security T12) asked for this limit, so it is not scope creep. Minified or generated one-line files lose their colouring, but they are rare under `src/`, `app/` and `lib/`. The spec does not mention a limit.
2. **Import graph limit.** `static-analysis.ts:24` caps the gap between `import` and `from` at 1000 characters. A named-import list longer than that is missed in the import graph. Review 01 suggested 500, so 1000 is more lenient. The effect is only on entry-point ranking.
3. **Fail closed on Vercel (story 24, AC9).** `composition-root.ts` makes every store call fail when `VERCEL_ENV` is set and the Upstash variables are missing. This is what review 01 asked for. A preview or staging deployment without Upstash now fails every analysis, and `loadTour` returns null so shared tour URLs read as "not found". The spec does not say how previews should behave. Confirm that this is intended.
4. **Minor scope creep.** `loadTour` now catches `StoreFailure` and returns null. This follows from fix 2 and is reasonable, but the review did not list it. There is also a formatting slip at `highlight.ts:21` (`LANGUAGES:Record`).
5. **Spec silence on failure categories.** The spec defines no failure categories (story 9 only says "recoverable error"), so the new log reasons `upstream_error` and `store_error` are not backed by any spec line.

**Worst issue:** None blocking. The most notable point is that previews without Upstash now fail closed, which the spec does not address (finding 3).

## Security

**Result:** done
**Threats:** T1 holds, T2 holds, T3 holds, T4 holds, T5 holds, T6 holds, T7 holds, T8 holds, T9 holds, T10 holds, T11 holds (bounded, with residual cost), T12 holds (residual cost)

**Blocking:** None

**Non-blocking:**
1. **T11: the regex is linear now, but its constant factor is large.** `/Users/yanismohamed/Desktop/agent-baseline/src/core/static-analysis.ts:24`. Capping the gap at `{0,1000}?` removes the quadratic case. Each start position now costs at most about 1000 steps, and `totalSourceBytes` (1.5 MB) caps the total. One ambiguity remains: `\s+` and the gap class `[^"'`;]` both match whitespace, so `\s+` backtracks once per whitespace character and each time the gap rescans up to 1000 chars. An attack input is `"import" + " ".repeat(990)` repeated through 1.5 MB of `src/*.ts`. That gives about 1.5e9 regex steps, roughly 9 times the `import x ` case, so likely several seconds of blocked event loop. It still runs before the cost pre-check and the daily slot, so it can be repeated up to the burst limit. I worked this out from the code and did not measure it. The new test (`/Users/yanismohamed/Desktop/agent-baseline/src/core/hostile-input.test.ts`) covers only 3 files of `import x `, not the whitespace-run case or the full 1.5 MB. Fix: replace `\s+(?:type\s+)?` with a single `\s` (the gap already absorbs `type `), optionally exclude `\n` from the gap, and add a 1.5 MB whitespace-run case to the test.
2. **T12: each line is now capped, but each request can still cost a lot.** `/Users/yanismohamed/Desktop/agent-baseline/src/web/highlight.ts:40`. `tokenizeMaxLineLength: 2000` closes the single-huge-line case (the option exists in the installed Shiki types). Lines of 1999 chars are still tokenized, up to 500 lines per step and 10 steps, on every uncached, unthrottled `GET /tour/...`, and `tokenizeTimeLimit` is left at its 500 ms per line default. Fix: cache the tokens per tour key, or lower `tokenizeTimeLimit`.
3. **Threat model out of date.** `/Users/yanismohamed/Desktop/agent-baseline/docs/features/guided-tour/architecture.md`: the Threats table has no T11 or T12 rows. Fix: add them, each with its control and test.
4. **T10: SET NX EX + INCR, a minor residual.** `/Users/yanismohamed/Desktop/agent-baseline/src/adapters/upstash-store.ts:28-29`. If a key expires between `SET NX` and `INCR`, `INCR` recreates it without a TTL. With the current key design nobody can exploit this:
   - burst keys are named per window, and a key always expires at or after its window ends;
   - day keys carry their date and expire after midnight plus 1 h, and the cap key lives 48 h.

   The only effect is an orphaned key with no TTL when instance clocks are skewed. Fix if wanted: a Lua `INCR` + `EXPIRE NX`, or a pipeline.

**Checked and closed:**
- **AbortSignal:** `/Users/yanismohamed/Desktop/agent-baseline/src/adapters/claude.ts:30`. `AbortSignal.timeout(timeoutMs)` covers all SDK retries. `timeoutMs` is `min(model timeout, remainingMs())` in `composition.ts:65` and `summaries.ts:57`.
- **Fail-closed store:** `/Users/yanismohamed/Desktop/agent-baseline/src/server/composition-root.ts:50`. On Vercel without the Upstash variables every store call throws. `guardStore` turns that into `failed/store_error` before the burst limit, so no GitHub or model call happens. `loadTour` returns null.
- **consumeDaily:** `/Users/yanismohamed/Desktop/agent-baseline/src/core/limits.ts:74-77`. An IP already over its limit no longer takes a global slot, and the order cannot be abused.
- **T8 log fields:** none of them can leak upstream detail.
  - `store_error` logs only requestId, outcome, reason and durationMs. The error is dropped in `analyser.ts:33`, and `store-errors.test.ts` asserts the error text does not reach the log.
  - `upstream_error` is a fixed literal.
  - `haikuUpstreamFailures` is a count.

  No new field reaches the client: a failure still returns `{kind:"failed", requestId}`.

**Audits:**
- `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- `git grep` for `sk-ant-|ghp_|github_pat_` under `src`: no matches. No added diff line matches either.
- No `.env*` file in the commit range, and `package.json` and the lockfile are unchanged in this round.
- I did not read `.env` and sent no request to production.

**Worst issue:** the T11 import regex is no longer quadratic, but whitespace runs can still cost about 1.5e9 synchronous steps per analysis, before the cost pre-check.

## Summary

- **Standards:** 0 blocking, 6 non-blocking; both review-01 blockers confirmed fixed and tested. Worst: the AbortSignal test would pass without the fix.
- **Spec:** 0 blocking, 5 non-blocking; 17/17 acceptance criteria and 34/34 stories still hold. Worst: previews without Upstash fail closed, which the spec does not address.
- **Security:** 0 blocking, 4 non-blocking; T1 to T12 hold. Worst: the bounded import regex still costs about 1.5e9 steps on 1.5 MB of whitespace runs, before the cost pre-check (estimated, not measured).
