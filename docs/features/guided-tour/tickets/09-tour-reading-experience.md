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
