# 14: Landing Split hero (design v2)

Status: ready
Blocked by: 13
Spec stories: 27, 22, 23

## What to build
The landing page's v2 composition, prototype variant B (Split), as specified in design.md Screen 1 and Visual direction: copy and form on the left, the real `ExampleStep` inside the layered app-frame on the right (stacked faded frames, one-time border sweep, soft halo), faint masked grid and capped radial glow behind, staggered entrance (movement only), then "How it works" and "What it can read" as hairline cards with the 2 px hover lift. Use the `design-taste-frontend` skill for composition and run its browser finish gate; design.md wins where they conflict.

## Acceptance criteria
- [ ] At 1440 × 900 the headline, URL field, button, helper text and the example tour step are all above the fold.
- [ ] At 390 px the layout stacks with no horizontal scroll and the field comes before the example.
- [ ] The example step is the real `ExampleStep` (real highlighted code), not an image.
- [ ] Muted text over the glow stays at least 4.5:1 (`--muted-hero`, glow opacity caps from design.md).
- [ ] Reduced motion: no entrance movement, no border sweep, no loops.
- [ ] axe passes at 1440 and 390 px; existing landing e2e tests still pass; `npm run check` passes.
- [ ] The `design-taste-frontend` finish gate was run and its result is recorded in Notes.

## Seams under test
Seam 2 (Playwright with axe).

## Notes
Visual reference: `docs/features/guided-tour/design-v2/hero-b-1440.png`, `hero-b-390.png`, and `docs/features/guided-tour/design-v2/prototype/hero.html?variant=b`.
