# 14: Landing Split hero (design v2)

Status: in-progress
Blocked by: 13
Spec stories: 27, 22, 23

## What to build
The landing page's v2 composition, prototype variant B (Split), as specified in design.md Screen 1 and Visual direction: copy and form on the left, the real `ExampleStep` inside the layered app-frame on the right (stacked faded frames, one-time border sweep, soft halo), faint masked grid and capped radial glow behind, staggered entrance (movement only), then "How it works" and "What it can read" as hairline cards with the 2 px hover lift. Use the `design-taste-frontend` skill for composition and run its browser finish gate; design.md wins where they conflict.

## Acceptance criteria
- [x] At 1440 × 900 the headline, URL field, button, helper text and the example tour step are all above the fold.
- [x] At 390 px the layout stacks with no horizontal scroll and the field comes before the example.
- [x] The example step is the real `ExampleStep` (real highlighted code), not an image.
- [x] Muted text over the glow stays at least 4.5:1 (`--muted-hero`, glow opacity caps from design.md).
- [x] Reduced motion: no entrance movement, no border sweep, no loops.
- [x] axe passes at 1440 and 390 px; existing landing e2e tests still pass; `npm run check` passes.
- [x] The `design-taste-frontend` finish gate was run and its result is recorded in Notes.

## Seams under test
Seam 2 (Playwright with axe).

## Notes
Visual reference: `docs/features/guided-tour/design-v2/hero-b-1440.png`, `hero-b-390.png`, and `docs/features/guided-tour/design-v2/prototype/hero.html?variant=b`.

### Implementer notes (2026-11-15)
- Branch `worktree-agent-ac680fc9dd40ef4f4` (main at c0c544d merged by fast-forward). Tests: new `e2e/landing-hero.spec.ts` (13 tests: fold at 1440 x 900, split edges, frame stack, real Shiki step, 390 and 320 no h-scroll and field before example, glow opacity cap, hero text never `--muted-foreground`, entrance movement-only with 90 ms stagger, sweep once and glow within 5 s, 2 px card lift, reduced motion). Existing axe at 1440 and 390 still pass. `npm run check` green (226 vitest), full e2e `E2E_PORT=3114`: 142 passed.
- Decisions: (1) `.on-glow` scopes `--muted-foreground: var(--muted-hero)` on the hero, so the shared `UrlForm` helper text follows without a prop. (2) Glow is one element with `opacity: .3` (cap) breathing twice (5 s), `.hero-grid` masked grid, `.app-frame` + `.frame-ring` (conic border sweep via `@property --ang`, once) + two `.frame-back` copies (lg only, aria-hidden). (3) `ExampleStep` now renders the frame and a header row "pmndrs/zustand, Step 2 of 8"; `CodePane` compact is 13 px and max 12 to 13 rem tall so the whole step fits above the fold at 900 px. (4) Entrance keyframes now 14 px, 600 ms, design easing. (5) CSP untouched; no external asset.
- Finish gate (`design-taste-frontend`, `gate.mjs`, 3 rounds): `GATE: OPEN 27`. Remaining FAILs judged not applicable because design.md (approved, wins) requires them: text-only hairline cards and no animation after the hero (no-visual, card-visual, text-only, moment-none), the app-frame stack spilling behind the hero and the full-width grid/glow layers (spill, container-edges, right-edge, overlap-text), a vertically centred hero split (split-pair), a scrollable code region (row-lines, cut-text at 390), the app shell's skip link/bar outside `.wrap` (container-edges, container). A trial of full-screen "How it works" and "What it can read" sections made them sparse (empty-area) and was reverted; section-height/one-section on those two stay open. No waivers file was written.
- Follow-ups: owner may want the two lower sections one screen each (design.md says so, gate says they are short); then they need richer content.
- Screenshots: `test-results/v2-shots/` (git-ignored).
