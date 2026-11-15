# 13: Dark design system, navigation bar and tour page (design v2)

Status: ready
Blocked by: none
Spec stories: 27, 28, 28a (AC15)

## What to build
The v2 visual foundation and the persistent navigation from `design.md` (approved v2): one dark token set with no light mode and no system-preference branch, Geist fonts self-hosted, the new `Button` variants, the single `catppuccin-mocha` Shiki theme, the `SiteNav` on every screen (landing, tour, not-found, error) with the `NewAnalysisDialog` (native `<dialog>` hosting the existing `UrlForm`, opened by the "New analysis" button or `Ctrl K` / `⌘K`), `CopyLinkButton` moved out of `TourView`, and the restyled tour page and code pane. The landing hero composition is ticket 14; here the landing only has to keep working with the new tokens and nav.

## Acceptance criteria
- [ ] Every screen renders the dark theme whatever `prefers-color-scheme` says (AC15); no `next-themes`, no theme toggle, no light token block left in `globals.css`.
- [ ] `SiteNav` is on every screen: the logo goes home; on a tour page it shows the repository and short commit; "New analysis" opens the dialog from any screen, including a tour page, with no Back navigation needed (story 28a).
- [ ] The dialog: visible label, refusals and progress shown in place as on the landing, `Esc` closes it and returns focus to the trigger, `Ctrl K` / `⌘K` opens it, closing during an analysis abandons the client wait with no confirmation; success navigates to the new tour.
- [ ] Below 640 px the nav follows the Mobile section of design.md (icon-only buttons keep an accessible name through visually hidden text).
- [ ] Code is highlighted with the single `catppuccin-mocha` theme; `CodeToken` is `{ text, color }`.
- [ ] The too-many-files refusal pluralises correctly ("1 source file", "N source files") (`src/components/refusal-alert.tsx`).
- [ ] Every motion has a reduced-motion fallback; ambient loops stop within 5 s.
- [ ] The gradient headline text has a forced-colors fallback, checked with Chromium forced-colors emulation.
- [ ] e2e: light-mode axe runs removed; axe passes (0 violations) on landing, tour at 1440 and 390 px, nav closed and dialog open; a test opens the dialog from a tour page and reaches a new tour.
- [ ] CSP unchanged (fonts are self-hosted); `npm run check` and the full e2e suite pass.

## Seams under test
Seam 2 (Playwright with axe, fixtures). Seam 1 only for the pluralisation if it lives in a pure function.

## Notes
Follow the Handoff section's Implementation map in design.md. Visual reference: `docs/features/guided-tour/design-v2/nav-a-*.png` and the prototype at `docs/features/guided-tour/design-v2/prototype/nav.html?variant=a`.
