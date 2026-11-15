# 13: Dark design system, navigation bar and tour page (design v2)

Status: in-progress
Blocked by: none
Spec stories: 27, 28, 28a (AC15)

## What to build
The v2 visual foundation and the persistent navigation from `design.md` (approved v2): one dark token set with no light mode and no system-preference branch, Geist fonts self-hosted, the new `Button` variants, the single `catppuccin-mocha` Shiki theme, the `SiteNav` on every screen (landing, tour, not-found, error) with the `NewAnalysisDialog` (native `<dialog>` hosting the existing `UrlForm`, opened by the "New analysis" button or `Ctrl K` / `⌘K`), `CopyLinkButton` moved out of `TourView`, and the restyled tour page and code pane. The landing hero composition is ticket 14; here the landing only has to keep working with the new tokens and nav.

## Acceptance criteria
- [x] Every screen renders the dark theme whatever `prefers-color-scheme` says (AC15); no `next-themes`, no theme toggle, no light token block left in `globals.css`.
- [x] `SiteNav` is on every screen: the logo goes home; on a tour page it shows the repository and short commit; "New analysis" opens the dialog from any screen, including a tour page, with no Back navigation needed (story 28a).
- [x] The dialog: visible label, refusals and progress shown in place as on the landing, `Esc` closes it and returns focus to the trigger, `Ctrl K` / `⌘K` opens it, closing during an analysis abandons the client wait with no confirmation; success navigates to the new tour.
- [x] Below 640 px the nav follows the Mobile section of design.md (icon-only buttons keep an accessible name through visually hidden text).
- [x] Code is highlighted with the single `catppuccin-mocha` theme; `CodeToken` is `{ text, color }`.
- [x] The too-many-files refusal pluralises correctly ("1 source file", "N source files") (`src/components/refusal-alert.tsx`).
- [x] Every motion has a reduced-motion fallback; ambient loops stop within 5 s.
- [x] The gradient headline text has a forced-colors fallback, checked with Chromium forced-colors emulation.
- [x] e2e: light-mode axe runs removed; axe passes (0 violations) on landing, tour at 1440 and 390 px, nav closed and dialog open; a test opens the dialog from a tour page and reaches a new tour.
- [x] CSP unchanged (fonts are self-hosted); `npm run check` and the full e2e suite pass.

## Seams under test
Seam 2 (Playwright with axe, fixtures). Seam 1 only for the pluralisation if it lives in a pure function.

## Notes
Follow the Handoff section's Implementation map in design.md. Visual reference: `docs/features/guided-tour/design-v2/nav-a-*.png` and the prototype at `docs/features/guided-tour/design-v2/prototype/nav.html?variant=a`.

### Implementer notes (2026-11-15)
- Branch `ticket/13-dark-design-system-and-navigation-bar` (based on `main` at 88eda61). Result: `npm run check` green (22 files, 226 vitest tests), full e2e 129 passed (`E2E_PORT=3113 npx playwright test`).
- Tests: new `e2e/dark-theme.spec.ts` (dark whatever the preference, no `prefers-color-scheme` in shipped CSS, self-hosted fonts, catppuccin-mocha colour, forced-colors fallback, motion finite and 5 s max, reduced motion), `e2e/site-nav.spec.ts` (bar on landing, tour, not-found; dialog open, Esc and focus return, Ctrl K, refusal in place, success navigates, closing while analysing aborts the request with no confirmation and keeps the URL, 390 px bar and dialog, axe on tour plus dialog open plus refusal plus not-found at 390 and 1440), `src/web/source-files.test.ts` (seam 1, pluralisation). Light-mode axe/colour runs removed from the older specs; the landing Tab-order test now passes through the bar.
- Decisions: (1) one status region for the whole app (`AnnouncerProvider` in the layout, used by `UrlForm`, `TourView` and `CopyLinkButton`), so the old per-form and per-tour regions are gone. (2) The dialog renders its `UrlForm` only while open: no duplicate `#repo-url`, closing unmounts the form, which aborts the client wait (new unmount cleanup in `UrlForm`); the typed URL is kept through a new optional `onUrlChange` prop. (3) The bar derives the tour context from the pathname (`src/web/tour-path.ts`, same segment regexes as the core); not-found and error screens carry `data-tour-missing` and a CSS `:has()` rule hides the context chips, Copy link and the dialog's "current tour" sentence, so the server-rendered bar is right without JS. (4) On the landing "New analysis" is an in-page link that scrolls and focuses `#repo-url`; Ctrl K / Cmd K does the same. (5) The dialog's example link is `UrlForm`'s own "Try an example: pmndrs/zustand" (the design's footer text says honojs/hono; kept the cached evaluation repo per v1 Open question 5). (6) The `.tok` class and `--tok-*` variables are gone (token colour is inline). (7) The pluralisation also applies to the "too small" refusal ("1 source file").
- Landing: only enough for the new tokens and bar (gradient on "any TypeScript repo.", hairline cards, bar's `#how` target). The Split hero composition, aurora, app-frame and entrance are ticket 14.
- Not covered by an automated test: the tour error boundary (`error.tsx`) was restyled and gets the bar from the layout and `data-tour-missing`, but no e2e fixture makes a tour page throw. The hero-glow contrast check from design.md needs the glow, which arrives with ticket 14. VoiceOver/NVDA pass stays a manual go-live check.
- Follow-ups: `.gitignore` now ignores `test-results/` (screenshots for the report were saved there). Ticket 14 should reuse `.accent-fill`, `.grad-text`, `.focus-ring` from `globals.css`.
