# 09: Tour reading experience: highlighted code, navigation, shareable link

Status: in-progress
Blocked by: 04
Spec stories: 11, 16, 17, 18, 19, 20, 21, 26, 27, 28

## What to build
The tour page as designed: overview with its steps list, then each tour step with the explanation beside the file's code (Shiki highlighting, line numbers, first 500 lines with a "view the full file on GitHub" notice), the GitHub link pinned to the analysed commit, the commit badge, "step N of M", previous and next by buttons and arrow keys, direct selection through the stepper (desktop) or the "All steps" sheet (mobile), `?step=N` in the URL with `replaceState`, "Copy link", and the "We couldn't find that tour" state.

## Acceptance criteria
- [ ] Each step shows path, role, why, highlighted code with line numbers, and a GitHub link to `blob/<sha>/<path>` (AC 7).
- [ ] The tour opens on the overview, shows "step N of M", and navigates by Previous/Next, ArrowLeft/ArrowRight (ignored inside the code region, fields and dialogs) and direct selection (AC 8).
- [ ] `/tour/<owner>/<repo>/<sha>?step=3` reopens step 3; the full commit SHA is in the commit badge's accessible name (AC 9).
- [ ] A file over 500 lines shows the first 500 and the truncation notice.
- [ ] Code renders as Shiki tokens mapped to React elements: the codebase has no `dangerouslySetInnerHTML`; the XSS fixture tour (path `src/<img src=x onerror=alert(1)>.ts`, text with `</script>` and a `javascript:` link) shows the text literally, opens no dialog and injects no element (T4).
- [ ] Every `href` on the page is server-built (GitHub file, commit, repository); none comes from model text (T1, T4).
- [ ] An unknown, malformed or expired tour URL shows the not-found state and never calls GitHub or Claude.
- [ ] Playwright with axe: no violations at 390 px and 1440 px, light and dark (system preference), keyboard-only walkthrough of every step; token colours meet 4.5:1 on the code background on a fixture file (AC 15).

## Seams under test
Seam 2 (browser, e2e mode with fixture tours in the store); `loadTour` through seam 1 for the not-found cases.

## Notes
Branch: `ticket/09-tour-reading-experience`, based on `main`, then `main` (05aa637, E2E_PORT) merged in. Verification: `npm run check` green (156 Vitest tests, audit clean, secret grep clean); `E2E_PORT=3109 npm run test:e2e` 89 Playwright tests green (production build, `GUIDED_TOUR_FAKES=1`).

Built: `src/web/highlight.ts` (server-only Shiki), `src/components/code-pane.tsx`, `tour-view.tsx` rewritten (header with commit badge and Copy link, stepper, "All steps" sheet, controls, announcer, arrow keys, `?step=N` with `replaceState`), `error.tsx`, `generateMetadata` for the title, fixtures `fixtures/reading` (600-line file plus a token-rich file) and a scripted tour for it, new `e2e/tour-reading.spec.ts`, a T4 source-scan test, a seam-1 test of `loadTour` (unknown, malformed, expired: no GitHub or Claude call). New runtime dependency: `shiki` 4.6.0 (in the Stack table).

Decisions:
- Shiki 4 API checked against shiki.style (dual themes) and the installed 4.6.0 types and output, not memory: `codeToTokens(code, { lang, themes: { light, dark }, defaultColor: false })` returns `tokens[line][i]` with `content` and `htmlStyle` `{ "--shiki-light", "--shiki-dark" }`. Tokens go to the client as plain data, rendered as spans with CSS variables; CSS picks the colour from `prefers-color-scheme`. No `dangerouslySetInnerHTML` anywhere (grep test).
- The standard `github-light/dark` themes failed the 4.5:1 test (red first: keywords and comments at 3.3 to 4.3), so the code uses `github-light-high-contrast` / `github-dark-high-contrast`, as design.md allows.
- "All steps" sheet is a native `<dialog>` (`showModal`): focus trap, Esc and focus return come from the browser, no Radix dependency. Arrow keys are ignored in the code region, fields and dialogs; the listener is on `document` so it works with focus on the body.
- `?step=N` is parsed server-side (page `searchParams`), so the right step is in the first HTML; invalid, 0 or out of range gives the overview.
- Commit badge accessible name is "<sha7>, analysed at commit <full sha>. Opens the commit on GitHub." (axe's label-content-name-mismatch needs the visible short SHA in the name).
- Step sections are `h2` under the `h1` (no skipped levels) instead of the design's `h3`. The skip link got `z-50` so the sticky header never covers it (layout.tsx).
- Fixture `fixtures/reading` has a dedicated scripted tour (long file first, rich file second); other repos keep the generic one.
- Pre-existing e2e fixed: the headers test navigated before the client navigation finished (ERR_ABORTED); it now waits for the URL.

Not done / deviations:
- No `loading.tsx`: with a loading boundary Next streams 200 before `notFound()`, so unknown tours would stop returning 404 (tested). The design's first-load skeleton is dropped; follow-up if wanted (needs a different not-found mechanism).
- The "Finish" state is the existing behaviour (back to the overview), not the design's closing screen with "Back to step 1" / "Analyse another repository".
- The code pane header shows the line count only (no language label); the GitHub link stays in the explanation column on mobile (design puts it after the code).
- Highlighting runs per request (no cache); fine for 10 files, a cache keyed by tour key is a follow-up if latency shows.
- Manual VoiceOver pass remains for go-live (ticket 12).
