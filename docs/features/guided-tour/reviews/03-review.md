# Review 03

Status: blocking
Fixed point: 88eda61 (design v2 approved) to c7bae09

## Standards

**Result:** done

`tsc --noEmit` and `eslint src e2e` both come back clean. `vitest` passes (226/226). I did not run the e2e suite.

**Blocking:**
1. `src/components/announcer.tsx:13` together with `src/components/new-analysis-dialog.tsx:867`. The app's only `role="status"` region is rendered outside the `<dialog>`. `showModal()` makes everything outside the dialog inert, and inert content is removed from the accessibility tree. So while the dialog is open, `announce(STAGES[index].label)` and "Opening your tour" (`url-form.tsx:92,130`) change the region's text, but screen readers never hear it. That breaks design.md:425 and :635 for the whole analysis run from the dialog. The e2e checks would not catch it: `progress.spec.ts:20` and `site-nav.spec.ts` read the region's `textContent` or `getByRole("status")`, which still pass while the region is inert. Fix: put the region into the open modal (`createPortal` into `dialog[open]` when one exists), or have `NewAnalysisDialog` render its own region inside the dialog and route `useAnnounce` to it through a nested provider. Then add an e2e test that the status node is inside the dialog, or that `page.accessibility.snapshot()` lists it while the dialog is open.

**Non-blocking:**
1. `globals.css:279` `.accent-fill:hover:not(:disabled)` has specificity 0,3,0. That beats `.accent-fill:focus-visible` (0,2,0), so when the mouse rests on a keyboard-focused primary button, the hover shadow replaces the focus ring. Fix: add `.accent-fill:hover:focus-visible` with the ring shadow, or put the ring on `outline` instead of `box-shadow`.
2. `globals.css:263-271` uses `.focus-ring { outline: none }` with a ring drawn only by `box-shadow`. Forced-colours mode removes box-shadows, so there is no focus indicator at all there. Fix: `outline: 2px solid transparent; outline-offset: 2px;`, which forced colours turns into a visible outline.
3. `new-analysis-dialog.tsx:917-919` closes the dialog when `event.target === currentTarget`. A text selection that starts in the field and is released over the scrim also counts as that click, so the dialog closes mid-selection and the running analysis is aborted. Fix: record the `pointerdown` target and close only if the press also started on the dialog element.
4. `src/web/tour-path.ts:6-8` copies `OWNER` and `REPO` from `src/core/url.ts:3-4` (Duplicated Code). `url-form.tsx:116` keeps a third tour-path regex. Fix: export the regexes from core, and use `parseTourPath(terminal.href)` in `UrlForm`.
5. `src/web/source-files.ts:5`: with the `fallback = ""` default, `sourceFiles(undefined)` returns `" source files"` with a leading space. Every caller passes a fallback anyway. Fix: make `fallback` required (Speculative Generality).
6. `tour-view.tsx:1121`: `const focusRing = "focus-ring"` is now a Middle Man around a literal. Fix: inline the class name.
7. `.gitignore:13` adds a second `test-results/` line. Fix: delete it.
8. `new-analysis-dialog.tsx:817` uses the deprecated `navigator.platform`. Fix: prefer `navigator.userAgentData?.platform` and fall back to `navigator.platform`.

**Worst issue:** the single live region sits outside the modal dialog, so screen-reader users hear none of the stage announcements while an analysis runs from the dialog, and the tests still pass.

## Spec

**Result:** done (static trace of the diff against spec, design.md and tickets 13 and 14; suites not re-run)

**Coverage:** 17 of 17 requirements implemented for the v2 scope (stories 27, 28, 28a, AC15; tickets 13 and 14 acceptance criteria). No regression found in AC1 to AC14 or AC16 to AC17. The diff touches the UI, `highlight.ts` and the refusal pluralisation, not the analysis core.

**Blocking:** None

**Non-blocking:**
1. Scope creep, commit c7bae09 (`src/app/page.tsx`): the new `SectionIntro` eyebrows ("Pipeline", "Scope"), the intro paragraphs, the icon tiles and a "Paste a repository" button after the limits grid were not in design.md, which says the cards are text-only hairline cards keeping their v1 content. The owner should confirm and update design.md.
2. Unsupported claim in the "How it works" intro (`page.tsx`): "usually under a minute for a repository you have never seen". Neither the spec nor design.md states a duration; check it against measurements before keeping it.
3. Design.md asks for "one section per screen" for the two lower landing sections, and neither has a min-height. Ticket 14 already flags this as a follow-up. Spec ambiguity for the owner.
4. Ticket 13 notes record that the `error.tsx` boundary has no e2e test. Accepted gap in tests, not behaviour.
5. Spec ambiguity: story 28a says the bar is "on every screen" and AC15 does not list it. Consider adding a criterion.

**Worst issue:** commit c7bae09 adds landing content (icon tiles, section intros, a closing CTA, an unsourced "under a minute" claim) that design.md did not specify.

## Security

**Result:** done
**Threats:** T1 holds, T2 n/a, T3 n/a, T4 holds, T5 holds, T6 holds, T7 holds, T8 holds, T9 n/a, T10 n/a, T11 n/a, T12 holds

Scope: client components, CSS, `src/web` helpers, e2e specs and `package.json`/lockfile only. Nothing changed under `src/app/api`, `src/core`, `src/server`, `src/adapters`, `src/proxy.ts` or `src/config.ts`.

**Blocking:** None

**Non-blocking:**
1. T4/T1, `src/web/tour-path.ts:6-16`. Nav values come only from a path passing three anchored regexes and reach `href` only as `https://github.com/${owner}/${repo}[/commit/${sha}]`. Gaps: (a) `REPO` accepts `.` and `..`, unlike `core/url.ts`; no attack traced, worst case a link to `https://github.com/`. Fix: reject them as the core does. (b) `parseTourPath` has no unit test for hostile segments. Fix: add a table test.
2. T4, `src/components/site-nav.tsx:41-68`. On the not-found screen any well-formed path still puts a chip in the DOM linking to `github.com/<owner>/<repo>`, hidden only by CSS. Host is fixed to github.com, low impact. Fix: render the chips only when the page confirms the tour exists.
3. T7, `architecture.md` Stack table: `geist@1.9.2` is a new runtime dependency (official Vercel package, OFL, peer dep `next` only, no install scripts) missing from the Stack table. Fix: add it.

Audits: `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; secret greps over tracked files, history and `.next/static` clean; no `.env` added; no `NEXT_PUBLIC_` or `process.env` in components; no `dangerouslySetInnerHTML`, `innerHTML`, `eval(` or `new Function` in source. CSP unchanged.

**Worst issue:** `parseTourPath` accepts `.` and `..` as repo names, unlike the core validator; no exploit found.
