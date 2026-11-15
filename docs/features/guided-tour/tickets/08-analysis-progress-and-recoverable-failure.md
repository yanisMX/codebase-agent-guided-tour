# 08: Analysis progress stages and recoverable failure on the landing

Status: in-progress
Blocked by: 04
Spec stories: 8, 9

## What to build
While an analysis runs, the landing replaces the form in place with "Building your tour of {owner}/{repo}" and the 4 stages (Downloading the repository, Reading the structure, Summarising files with "n of N files", Composing your tour), each pending, in progress or done, announced once per change to screen readers. "Cancel and edit URL" abandons the wait only. After 60 s in stage 3 or 4 a "taking longer than usual" line appears. A failure shows "Something went wrong while building the tour" with Retry and Edit URL; offline shows "You seem to be offline" with Retry.

## Acceptance criteria
- [ ] Stage events arrive in order from the stream and drive the stage list; "Summarising files" shows a growing "n of N files" count (AC 11).
- [ ] A scripted failure shows the failure alert with its request id; Retry re-submits the same URL and can succeed; the typed URL is kept after failure and cancel (AC 11).
- [ ] The failure and refusal texts come only from the fixed list in design.md; no upstream text reaches the page (T8).
- [ ] One polite live-region announcement per stage change; focus moves to the progress heading on start and to the alert heading on failure.
- [ ] Spinner replaced by a static glyph under `prefers-reduced-motion: reduce`.
- [ ] Playwright with axe: no violations on the progress and failure states, at 390 px and 1440 px, light and dark.

## Seams under test
Seam 2 (browser, e2e mode with scripted stage timing and failures).

## Notes

Branch: `ticket/08-analysis-progress-and-recoverable-failure`, based on `main` (commit "08: ...").

Verification: `npm run check` green (Vitest 135 tests, audit and secret grep clean); `npm run test:e2e` 53 Playwright tests green (production build, `GUIDED_TOUR_FAKES=1`), 17 of them new in `e2e/progress.spec.ts`.

Built: `AnalysisProgress` (`src/components/analysis-progress.tsx`), `FailureAlert` (failure and offline, in `refusal-alert.tsx` with the single copy table), `UrlForm` states `checking -> analysing -> refused | failed | offline`, one visually hidden `role="status"` live region, an `AbortController` for "Cancel and edit URL", a 60 s timer from entering stage 3.

Decisions:
- Scripted timing lives in the e2e model and fixture repos, no core change: `fixtures/slow` (60 files, 3 parallel batches finishing 0.7 s apart, composing 1.5 s, so the count goes 25, 50, 60 of 60), `fixtures/stalled` (30 files, summaries held 20 s: cancel, slow notice with `page.clock.fastForward`, reduced motion and axe on the progress state), `fixtures/flaky` (`failAt: "getRepository"` with the new `failTimes: 1` on the fixture GitHub: fails once, then works, for Retry). The slow-notice line is tested with the Playwright clock, not a 60 s wait.
- Offline is tested with `context.setOffline`; the T8 test fulfils `/api/analyses` with a failure and a refusal line that carry extra `message`/`error` fields and asserts none reaches the page.
- Deviation from design.md ("heading gets role=alert"): axe reports `aria-allowed-role` (minor, best-practice) for `role="alert"` on an `h2`. The `role="alert"` is now on the alert container and focus still goes to the heading. Existing refusal tests (ticket 03) were adjusted to look for the focused heading inside the alert.
- Stages 1 and 2 pass within one render (milliseconds), so React coalesces them: they may not be announced or shown as in progress. The announcement test therefore asserts order, no repeats, no counts, and that the last two (which take seconds) are always there.
- The repo name in "Building your tour of {owner}/{repo}" is parsed from the typed URL (display only; the stream carries no repo). The `waiting` stage keeps the current stage and shows a note line; ticket 07 owns its real behaviour.
- A cached repo (no stage lines) still shows only "Checking..." until it navigates; the "Opening your tour" panel is for ticket 06.
- No change to `src/core/`, `src/config.ts` or the composition root.

Follow-ups:
- The worktree had no `node_modules`, so `npm ci` was run there (not committed).
- One earlier e2e run had five `ERR_CONNECTION_REFUSED` failures right after the dev server was reused from a previous run; two clean re-runs passed. Likely a stale server from an earlier interrupted run, not the code.
- `fixtures/stalled` leaves a 20 s timer on the e2e server per test; harmless, but tests should not assume the server is idle at the end.
