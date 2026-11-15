# 05: Cost controls and usage recording

Status: in-progress
Blocked by: 04
Spec stories: 29, 30, 33

## What to build
Before any model call, the analysis core estimates the cost of the planned requests (Haiku batches plus one composition) from the source size and the prices in config, and refuses an analysis above $0.20 with the "We can't analyse this one within our budget" message. Every model call has a constant `max_tokens`, explicit timeouts and a bounded SDK retry count; the whole analysis respects the 280 s deadline; the composition retry only runs when measured spend plus a new composition estimate stays at or below $0.20 and at least 130 s remain. Each analysis records its token usage and measured cost in the tour record and in one log line.

## Acceptance criteria
- [ ] A fixture whose estimate exceeds $0.20 is refused as `too_expensive` and the scripted Claude records zero calls (AC 13, T6).
- [ ] The estimate uses `ceil(chars / 1.8)` tokens per input, `max_tokens` for every output, and the per-model prices from config; a fixture with known sizes produces the expected estimate, computed by hand in the test (T6).
- [ ] Haiku `max_tokens` is 4,000 per batch and Sonnet's is 4,096, never derived from input; the SDK client is created with `maxRetries: 2` and the per-call timeouts from config (T6).
- [ ] When the first composition is invalid and measured spend leaves no room for another, the outcome is `failed` without a second Sonnet call (T6).
- [ ] When the deadline leaves less than 130 s, the retry is skipped; when the 280 s deadline is reached the outcome is `failed` (fake clock) (T6).
- [ ] The tour record and the single log line of each analysis hold input and output tokens per model, composition attempts, cost in USD and duration; the log line holds no header, IP, environment value or upstream body (AC 13, T5, T8).

## Seams under test
Seam 1 (analysis core with scripted Claude reporting usage, fake clock).

## Notes

Branch: `ticket/05-cost-controls-and-usage-recording`, based on `main` (main merged in for the too_few_files scope addition).

Verification: `npm run check` green (11 files, 154 Vitest tests, audit clean, secret grep clean); `npm run test:e2e` 36 Playwright tests green. In this worktree Next could not find `next` (the worktree has its own lockfile root), so e2e ran with a temporary, uncommitted `turbopack.root` in `next.config.ts` (restored afterwards). No real model calls made.

Built: `estimateRequestCost` (cost.ts), pre-check in `analyser.ts` (after archive read, before any model call), deadline handling in `summaries.ts` and `composition.ts`, cost half of the retry gate, per-model tokens and `estimatedCostUsd` in the log line, `compositionOutputSchema(minSteps)` and `minStepsFor`, `too_few_files` refusal, copy in `src/components/refusal-alert.tsx`. Tests: `src/core/cost-controls.test.ts` (seam 1), `src/adapters/claude-client.test.ts` (SDK client built with `maxRetries: 2`, SDK mocked at the boundary).

Decisions:
- Estimate = per request `ceil((system + user chars) / 1.8) + 500` input tokens, plus `max_tokens` output, priced from config (Haiku higher price above 100k estimated input). Ticket 04 open question 3: yes, the estimate now counts the whole prompt (system, delimiters, paths) and adds `limits.requestOverheadTokens = 500` per request for the injected output schema. The Sonnet prompt is planned with every summary at the maximum 400 chars (worst case). Batch planning still counts file content only (80,000 cap), unchanged. Real was about 0.9 x the content-only estimate (spike, ticket 04), so the full-prompt estimate stays above real usage; the zustand run ($0.028 measured) is far under it. A 200-file, 1.5 MB repository estimates over $0.20 and is refused.
- Retry gate: measured spend + estimate of a new composition (same formula, real prompt) must be <= $0.20, and >= 130 s remain.
- Deadline: each call's `timeoutMs` is `min(configured, time left)`; no new summary batch starts after the deadline; after the summaries, `failed` (reason `deadline`, no composition); a valid tour finished after the deadline is still returned (the platform limit is 300 s; discarding it would waste the spend).
- `too_few_files` (user decision): fewer than 3 source files (config `sourceFilesMin`), refused after the archive read, count in the refusal and log; 0 files stays `not_typescript`. Tour validator minimum is `min(5, source files)`; the stored-record schema floor is 3. The model schema sent to the API carries the same minimum.
- Log line: `inputTokens`/`outputTokens` totals kept, plus `haiku*`/`sonnet*` tokens, `costUsd`, `estimatedCostUsd`, `compositionAttempts`, `durationMs`; a test asserts the exact key set.
- UI touched only for the refusal copy: one added `case "too_few_files"` in `src/components/refusal-alert.tsx` (ticket 08 also edits that file; expect a trivial merge).

Follow-ups:
- Cache, limits and lock (tickets 06, 07) are still absent; the pre-check consumes no slot.
- No real-model smoke run of the new estimate (not needed for the ACs).
