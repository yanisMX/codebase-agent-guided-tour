# Review 01

Status: blocking
Fixed point: a9bc42d (docs-only initial commit) to 8081a3d

## Standards

**Result:** done
**Blocking:**
1. `src/core/composition.ts:70` (`if (!result.ok && result.error === "upstream") break;`) and `src/core/analyser.ts:166` (`if (!composition.ok) return finish(... { reason: "invalid_tour", ...measured })`). This is the known item, and the code confirms it. `Composition` has no failure cause, so a Sonnet upstream failure (401, timeout after SDK retries) is logged as `invalid_tour`. The same happens with `unreachableClaude` (`src/server/composition-root.ts:28`, missing API key). The test suite locks this in: `src/core/cost-controls.test.ts:196` expects `reason: "invalid_tour"` for `sonnet: () => ({ ok: false, error: "upstream" })`. That conflicts with the file's own rule "Upstream failures are logged by category" (`analyser.ts:44`). Fix: add `cause: "upstream" | "invalid"` to the `ok: false` arm of `Composition`. Map `upstream` to `upstream_error` (or `claude_upstream`) in the analyser. Also count Haiku upstream failures in `summariseFiles` and log them (e.g. `haikuUpstreamFailures`), so "every batch failed" can be seen. Change test 196 to expect the upstream reason, and add a test where every Haiku call and the Sonnet call fail upstream.
2. `src/adapters/upstash-store.ts:15-32`. Redis errors are never caught, so `analyse` throws when Redis fails. The architecture invariant says `analyse` "never throws for anything an input or an upstream can cause". The route's `catch` (`src/app/api/analyses/route.ts:96`) then returns `failed` with no log line at all, which is the same diagnosis gap as item 1. Fix: catch the error in the store or in the analyser, and return `failed` with `reason: "store_error"` through `finish`.

**Non-blocking:**
1. `src/core/limits.ts:72-76`: `consumeDaily` increments the global cap even when the IP increment is already over the limit. Refused race losers, and analyses that then fail upstream, burn global slots that are never given back. With a cap of 10 per day, a 401 outage uses up the whole day. Fix: skip the cap `incr` when the IP is over. Consider giving slots back on `upstream_error`.
2. `src/core/archive.test.ts:7-10`: this tests the internal `readArchive` directly, which the "Seams under test" section does not allow (only the URL parser is exempt). Its stated reason ("not visible through analyse until ticket 04") is out of date now that ticket 04 is merged. Fix: move the cases to `analyse` with the fixture GitHub.
3. Duplicated Code: `unreachableClaude` in `src/server/composition-root.ts:27` and `createUnreachableClaude` in `src/adapters/fixture-github.ts` do the same thing. Fix: keep one.
4. `src/adapters/upstash-store.ts:26-29`: `incr` and `expire` are two separate calls. If `expire` fails, the key never expires. Fix: send them together in a pipeline/`multi`.
5. `src/components/url-form.tsx:105`: on a non-OK response, the `requestId` the route already put in the JSON body (`route.ts:14`) is thrown away. Fix: parse the body and show its `requestId`.

Tests (203), `tsc --noEmit` and `eslint .` all pass with no errors.

**Worst issue:** when every Claude call fails upstream, the log says `invalid_tour`, and a test asserts that wrong reason, so a 401 outage looks like a model-quality problem.

## Spec

**Result:** done
**Coverage:** 17 of 17 acceptance criteria implemented, and 34 of 34 stories covered. This is checked against code, tests and ticket notes. I did not re-run the suites. I relied on the recorded results (183 Vitest, 111 Playwright, 89 for ticket 09) and the production facts you gave.

**Blocking:** None.

Evidence per requirement:
- **AC1 and story 12 (3-step minimum, too-small refusal under 3):** `minStepsFor` is `min(5, n)` at `src/core/tour.ts:41`. `sourceFilesMin: 3` is in `src/config.ts:25`. The `too_few_files` refusal fires before any model call at `src/core/analyser.ts:102`, with its own copy at `src/components/refusal-alert.tsx:47`.
- **AC2 (URL forms):** `src/core/url.ts` handles `.git`, a trailing slash and `/tree/<branch>`. Off-host URLs are refused before any network call.
- **AC3 (distinct refusals):** `not_found`, `not_typescript`, `no_source_roots`, `too_many_files` and `too_few_files` each have their own copy and a typed refusal.
- **AC4 (test files excluded):** `src/core/source-filter.ts:15-24` excludes `*.test.*`, `*.spec.*`, `__tests__`, lockfiles and build or vendor folders.
- **AC5, AC6, AC10:** the single archive is read in `src/core/archive.ts`. Paths are validated against the archive listing, with one regeneration (`composition.ts`). The cache lookup in `analyser.ts` happens before any model call.
- **AC7, AC8, AC9 (tour view):** the pinned GitHub URL is built by `githubFileUrl`. `src/components/tour-view.tsx` has the "Step N of M" counter, the arrow keys, the step jump sheet, `?step=N` and the commit badge. Cached tours reopen on the stable URL.
- **AC11 and AC12:** `analysis-progress.tsx` and the failure alert with a Retry action are present. `rate_limited` carries `retryAt`.
- **AC13 (budget):** `costPerAnalysisUsd` is 0.3 and is the only budget constant. Both the pre-check (`analyser.ts:119`) and the retry gate (`composition.ts:53`) read it. Real costs are $0.026, $0.072 and $0.141, all at or under $0.30.
- **AC14 (secrets):** `scripts/check-secrets.mjs` and a fixture-exclusion test cover it.
- **AC15 (interface quality):** the ticket notes record axe checks at 390 and 1440 px in both colour schemes.
- **AC16 (evaluation command):** `eval/` is present.
- **AC17 (deployment):** the app is live.

**Non-blocking:**
1. **Design deviations (ticket 09, accepted in its notes).** The design.md closing screen is replaced by "Finish" returning to the overview. There is no first-load skeleton (`loading.tsx`). The code pane shows no language label. Step headings are `h2`, not `h3`. The alert role is on the container, not the heading. The system font is used. None of these is a spec requirement.
2. **Spec ambiguity on story 5 and AC3.** A non-TS/JS repository with none of `src/`, `app/` or `lib/` gets the "no src/app/lib" message (`archive.ts:154`), not the "not TypeScript" one. A repository whose only TS files are tests or `.d.ts` also gets `not_typescript`, with slightly off copy. The orchestrator accepted this on 2026-11-15, but the spec does not define the precedence.
3. **Eval is stale for hono.** The recorded eval run shows hono refused as `too_expensive` at the old $0.20 budget. It has not been re-run at $0.30, so AC16's report has no real score for hono. The production run shows it now passes at $0.141.
4. **Open manual items.** The VoiceOver pass on the landing and the tour (AC15 "screen reader") is not done. The Upstash `incr` and TTL behaviour is only tested against the memory store. The Upstash region is unconfirmed.
5. **Cap values.** The global daily cap is 10 analyses a day (`config.ts:12`), which is about 300 a month. The spec's "roughly 35 to 100 per month" is written for $0.30 per analysis. This is the architect's call, but it is worth confirming against the 10 EUR monthly limit. Per-IP is 10 a day and matches the spec. The code adds a burst limit of 30 per 10 minutes, which is defence-in-depth rather than a requirement.
6. **Scope creep (minor).** The landing has an example step and an "opening your tour" panel. Both are in design.md and tickets 06 and 10. The "unknown IP" bucket on Vercel is a ticket 12 hardening item.
7. **Log-reason follow-up from ticket 12.** An upstream Claude error is still logged as `invalid_tour`. This is about logging detail, not a spec requirement.

**Worst issue:** No blocking gaps. The most notable non-blocking points are the unresolved precedence between the not-TS and no-source-folders refusals (finding 2) and the eval that still shows hono as refused (finding 3).

## Security

**Result:** done
**Threats:** T1 holds, T2 holds, T3 holds, T4 holds, T5 holds, T6 holds, T7 holds, T8 holds, T9 holds, T10 holds, T11 (new) broken, T12 (new) untested

**Blocking:** None

**Non-blocking:**
1. T11, ReDoS in the import lexer. `/Users/yanismohamed/Desktop/agent-baseline/src/core/static-analysis.ts:24`: the pattern `/\b(?:import|export)\s+(?:type\s+)?[^"'`;]*?\bfrom\s*["']…/` is quadratic. Attack: a repo whose `src/*.ts` files are 128 KB of `import x ` with no `;`, quote or backtick → thousands of start positions, each scanning to the end of the file. It runs synchronously, so it blocks the instance's event loop and is never checked against the deadline. It also runs before the cost pre-check, so a repo built to be refused `too_expensive` (many distinct external imports make the graph large) can repeat this 30 times per 10 min per IP without using a daily slot. I worked this out from the code and did not measure it (I am read-only). Fix: bound the gap (`[^"'`;\n]{0,500}?`) or use a linear scanner, and add a hostile-input test.
2. T12, Shiki CPU on unlimited GETs. `/Users/yanismohamed/Desktop/agent-baseline/src/web/highlight.ts:37`: `tokenizeMaxLineLength` is left at its default of 0 (no limit), the tour page has no rate limit, and highlighting runs again on every request. Attack: one cached tour of 10 files that are each a single 128 KB line, then repeated `GET /tour/...` → CPU per request. Fix: set `tokenizeMaxLineLength` (for example 2000), and cache the tokens per tour key.
3. T6, the token estimate is not an upper bound for non-ASCII text. `/Users/yanismohamed/Desktop/agent-baseline/src/core/cost.ts:8`: `chars/1.8` can undercount CJK or emoji text by a factor of 2 or more. Measured spend is only checked before the composition retry (`composition.ts:53`), not before the first Sonnet call. Fix: check measured spend plus the planned composition cost before the first composition too.
4. T6, model call duration is not bounded by the deadline. `/Users/yanismohamed/Desktop/agent-baseline/src/adapters/claude.ts:15,28`: the timeout applies to each attempt and `maxRetries: 2` is added on top, so one Sonnet call can run about 450 s, past the 280 s deadline and the 300 s function limit. Fix: `maxRetries: 0` for Sonnet, or pass an `AbortSignal` tied to `remainingMs()`.
5. T6, fail-open store. `/Users/yanismohamed/Desktop/agent-baseline/src/server/composition-root.ts:43`: on Vercel without the Upstash variables, the code silently falls back to the in-memory store, which gives per-instance limits only. Production does have the KV variables set today. Fix: fail closed when `VERCEL_ENV` is set.
6. T10, counter TTL is not atomic. `/Users/yanismohamed/Desktop/agent-baseline/src/adapters/upstash-store.ts:26-27`: `incr` then `expire` as two calls; if `expire` fails, an `rl:` key never expires. Fix: run `INCR` and `EXPIRE` in a single pipeline or a Lua script (or `SET NX EX` then `INCR`).
7. T2, download time limit. `/Users/yanismohamed/Desktop/agent-baseline/src/adapters/github.ts:113`: the 10 s metadata timeout signal also cuts off the body stream, so the effective download limit is 10 s instead of the 20 s in the Limits table. This is safe but does not match the table.

Limits table: every row matches `/Users/yanismohamed/Desktop/agent-baseline/src/config.ts`, including `costPerAnalysisUsd: 0.3`. The GitHub token scope and the console spend limit are checked by hand in the deploy checklist; I could not verify them.

**Audits:**
- `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- `git grep` for `sk-ant-|ghp_|github_pat_`: matches only in documentation text. `git log --all -G` over history: the same documentation lines only.
- No `.env` file added in the commit range; `.env.example` holds placeholders only. No `.next/static` exists locally.
- Production (read-only checks):
  - `/` and the 404 tour page return the exact CSP, nosniff, Referrer-Policy and Permissions-Policy from the threat model, plus HSTS.
  - One POST with `http://169.254.169.254/` returned `{"type":"refused","refusal":{"reason":"invalid_url"}}`.

**Worst issue:** the quadratic import regex (T11) lets one IP keep server CPU busy repeatedly without using a daily analysis slot.

## Summary

- **Standards:** 2 blocking, 5 non-blocking. Worst: an upstream Claude failure (401, timeout) is logged as `invalid_tour`, and a test asserts it; a Redis error makes `analyse` throw with no log line.
- **Spec:** 0 blocking, 7 non-blocking; 17/17 acceptance criteria and 34/34 stories covered. Worst: refusal precedence between `not_typescript` and `no_source_roots` is undefined in the spec; the eval report still shows hono refused at the old $0.20 budget.
- **Security:** 0 blocking, 7 non-blocking; T1 to T10 hold, T11 (new) broken, T12 (new) untested. Worst: quadratic import regex (ReDoS) runs before the cost pre-check and consumes no daily slot.
