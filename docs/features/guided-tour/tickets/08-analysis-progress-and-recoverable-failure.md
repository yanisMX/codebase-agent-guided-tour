# 08: Analysis progress stages and recoverable failure on the landing

Status: ready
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
