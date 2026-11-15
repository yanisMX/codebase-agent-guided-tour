# 10: Landing page that explains the product in a few seconds

Status: ready
Blocked by: 08
Spec stories: 25, 26, 27, 28

## What to build
The polished landing page from design.md, built with the `design-taste-frontend` skill: headline promise, the URL field with its helper text, a static rendering of a real tour step built from the tour page's own components, the stated limits, the "How it works" strip of the 4 stages, and the footer note on data. It hosts the form states from tickets 02, 03, 07 and 08 unchanged.

## Acceptance criteria
- [ ] The page states what the product does and for whom above the fold at 390 px and 1440 px (story 25).
- [ ] The example tour step uses the real explanation and code components with static data; no stock imagery or fake metrics.
- [ ] Light and dark follow the system preference; any motion has a reduced-motion fallback (AC 15).
- [ ] Playwright with axe: no violations, keyboard-only submit works, contrast WCAG 2.2 AA in both themes (AC 15).
- [ ] No new script source breaks the CSP: no console CSP violation (T8).

## Seams under test
Seam 2 (browser).

## Notes
