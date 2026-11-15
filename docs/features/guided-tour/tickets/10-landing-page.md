# 10: Landing page that explains the product in a few seconds

Status: done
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

Branch: `ticket/10-landing-page`, based on `main`.

Verification: `npm ci`, `npm run check` green (Vitest 154 tests, audit and secret grep clean); `E2E_PORT=3110 npm run test:e2e` 72 Playwright tests green, 19 of them new in `e2e/landing-page.spec.ts` (fold content at 390/768/1440, no horizontal scroll, landmarks and sections, example link, keyboard-only submit and example, light/dark tokens, hero motion and reduced motion, no CSP violation, axe WCAG 2.2 AA + best-practice at 390 and 1440 in both schemes).

Built: `src/app/page.tsx` (header, hero split with form and static example step, "How it works", "What it can read", footer), `src/components/landing/example-step.tsx`, hero entrance CSS in `globals.css`, and the "Try an example: pmndrs/zustand" button in `UrlForm` (fills the field, focuses it, never submits; only change to url-form).

Decisions:
- Example step is a static component with the tour page's markup (path heading, "Role in the project", "Why read it now", labelled focusable code region, same `InlineText`). `StepExplanation`/`CodePane` are not on main (ticket 09 is parallel), and the code is not highlighted. The code is a trimmed, simplified excerpt of zustand's `src/vanilla.ts`, hand-written, not fetched.
- Entrance motion is translate only, no opacity fade: axe in the existing progress tests samples mid-animation and a fade made contrast fail. Off under `prefers-reduced-motion`.
- Fonts unchanged (system stack); no images, no new dependency, no script source.
- design-taste-frontend gate (run against the production server with the Playwright Chromium via CHROME_PATH): 3 rounds used, `GATE: OPEN 19`. Remaining FAILs are conflicts with design.md or with the kit's own structure (its `.wrap`/`header.nav`/`footer.closing` classes and system.css, photograph/effect "no-visual", a dealt moment from its asset kit, sections of exactly one 100vh, kit nav with section links). design.md wins: fixed tokens, no stock imagery, no third-party assets. Applied from the skill: one container with equal edges, plain copy, real product UI as the proof, hero entrance, hover micro-interactions on the example link, one h2 per section, split columns on a shared 12-column grid.
- Mistake to flag: I ran `gate.mjs --done "dry run for listing"` once to read its state, which closed round 1 on a phrase that did not come from the user; I re-armed with `--start --new`. Rounds reported above are from the second build.

Follow-ups:
- After ticket 09 merges, replace the code block in `example-step.tsx` with the real `CodePane` (highlighted) and the explanation with `StepExplanation`.
- Ticket 12 must cache `pmndrs/zustand` so the example works.
- `.taste-skill/` (gate state) is untracked and not committed.
- Manual VoiceOver pass still due (design.md).

- Orchestrator, 2026-11-15: merged after ticket 09 (globals.css conflict resolved by keeping both blocks); main passes 183 Vitest and 111 Playwright tests. Accepted: taste gate OPEN 19 where design.md wins. Follow-up: swap the static code in `example-step.tsx` for the real `CodePane` now that ticket 09 is on main.
