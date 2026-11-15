# Design: Guided tour

Status: approved

**Version v2 (2026-11-15).** v1 was approved and built; the owner then changed stories 27 and 28a and asked for a visual and UX pass: dark only, "expressive showcase" style for employers, and a persistent navigation bar. Everything that v2 changes is marked **(v2)** or sits in a section titled v2; flows, states, copy tables and accessibility rules without a mark are unchanged from v1. The v1 light/dark system and the v1 header are superseded.

Inputs: `poc-brief.md`, `spec.md` (approved; stories 27 and 28a changed by the owner on 2026-11-15), `GLOSSARY.md`, `architecture.md`, `qa-report.md` (pass), the built UI under `src/app/` and `src/components/`, and the live app. Throwaway prototypes and their screenshots: `design-v2/`.

Scope split from the spec: the **landing** is built by an implementer using the `design-taste-frontend` skill (composition, hero, motion, its browser finish gate). This document fixes its content, states, copy, tokens, motion and accessibility constraints, and picks the hero composition (prototype verdict below); where the skill and this document conflict, this document wins. The **tour page** and the **navigation bar** are fully specified here.

## Principles

1. **Reading beats chrome.** The tour page exists to let a Contributor read an explanation and its code together. Everything else (header, navigation, metadata) stays small and quiet.
2. **One step, one file, one screenful of attention.** A tour step shows exactly one source file; the path is the heading. Never show two steps at once.
3. **Refusals are answers, not errors.** Each refusal says what is wrong with this repository and what to try instead, in the place where the Contributor can act on it immediately (the URL field, value preserved).
4. **Honest progress.** Four named stages, no fake percentage, no invented time promises. The Contributor knows it is working and which stage it is in.
5. **Untrusted text is only ever text.** Explanations come from a model and code comes from a stranger's repo. Both render as plain text or tokenised spans, never as raw HTML.
6. **(v2) Expressive on the landing, calm on the tour page.** Style lives in the hero, the buttons and the dialog. The reading surface stays quiet and the code is the only elevated object on it.
7. **(v2) Never lost.** Every screen has the same bar: home, a new analysis, and on a tour the repository and commit being read.

## Flows

Entry for every story: the landing page `/`. Outcome of a successful analysis: the tour page at a stable URL (`/tour/<owner>/<repo>/<sha>`, set in architecture.md).

### Flow A: start an analysis (stories 1 to 10, 24, 25)

The whole analysis lifecycle happens in place on the landing page: the form area swaps between idle, progress and a refusal/failure message. Only success navigates to the tour page. This keeps refusals next to the field, keeps the typed URL (WCAG 3.3.7), and avoids a half-built tour route for a repository that gets refused.

```mermaid
flowchart TD
  L[Landing: idle] -->|submit| V{URL valid?<br/>client + server, no network}
  V -->|no| E1[Inline field error: invalid URL]
  E1 -->|edit| L
  V -->|yes| C{Cached for repo + commit?}
  C -->|yes| T0[Brief 'Opening your tour' state] --> T[Tour page]
  C -->|no| RL{Under limits?}
  RL -->|daily IP limit| R1[Refusal: rate-limited, retry time]
  RL -->|global cap| R2[Refusal: capacity reached today]
  RL -->|ok| P[Progress: 4 stages]
  P --> X{Outcome}
  X -->|refusal: not found / private| R3[Refusal]
  X -->|refusal: not TS/JS| R4[Refusal]
  X -->|refusal: no src/app/lib| R5[Refusal]
  X -->|refusal: over 200 files| R6[Refusal]
  X -->|refusal: over cost budget| R7[Refusal]
  X -->|failure: transient or invalid tour| F[Failure with Retry]
  X -->|success| T
  R3 & R4 & R5 & R6 & R7 -->|edit URL| L
  F -->|Retry| P
  F -->|Edit URL| L
```

### Flow B: read a tour (stories 11 to 21)

```mermaid
flowchart TD
  T[Tour page opens on Overview] -->|Start tour / Next| S1[Step 1 of M]
  S1 -->|Next, right arrow| S2[Step 2 of M] -->|...| SM[Step M of M]
  SM -->|Next disabled; 'Analyse another repository' shown| L[Landing]
  S2 -->|Previous, left arrow| S1
  T & S1 & S2 -->|Step list / stepper| J[Jump to any step]
  S1 -->|View on GitHub at commit| GH[GitHub, new tab]
  T -->|Copy link| CL[URL on clipboard, announced]
```

Shared URL (story 20): opening `/tour/<owner>/<repo>/<sha>?step=3` lands directly on step 3; no step param means Overview. The step number is kept in the URL (`replaceState`, no history entry per step, so Back leaves the tour instead of paging through steps; Open question 3).

### Flow C: shared link to a tour that is gone (story 20, edge)

`/tour/<owner>/<repo>/<unknown-sha>` shows a not-found state with one action: "Analyse a repository" to the landing. (v2) The navigation bar is present on it, so "New analysis" and the home link are also available.

### Flow D: keyboard and screen reader (story 28)

Covered in Accessibility. Summary: the whole of Flow A, B and E is operable with Tab, Enter, Space, the left/right arrows and (v2) `Ctrl K` / `⌘K`, and each state change is announced.

### Flow E (v2): start a new analysis from anywhere (story 28a)

```mermaid
flowchart TD
  A[Any screen: landing, tour, not-found, error] -->|click New analysis, or Ctrl K / Cmd K| W{Which screen?}
  W -->|landing| F[Scroll to top, focus the hero field]
  W -->|anything else| D[Dialog: Analyse a repository, field focused]
  D -->|Esc, scrim or Close| B[Back to the same screen, focus on the button]
  D -->|submit| X[Same lifecycle as Flow A, inside the dialog]
  X -->|refusal, failure, offline| D
  X -->|cached or success| T[Navigate to the new tour, dialog closes]
  A -->|click the product mark| H[Landing]
```

The tour being read is never lost until the new one succeeds; closing the dialog returns to exactly where the Contributor was (the page never navigated).

## Screens

### Screen 1: Landing (`/`)  (restyled in v2)

**Purpose:** tell a Contributor in a few seconds what this is and for whom, and get a URL into the field. **Stories:** 1 to 10, 24, 25, 27, 28, 28a.

**Hierarchy (v2: composition is the Split hero, prototype variant B, chosen by the owner on 2026-11-15):** the nav bar is quiet; in the hero the eye lands on (1) the headline promise, with its second half in the accent gradient, (2) the URL field with its glowing action, (3) proof of what comes out (a real, static rendering of a tour step, built from the real `StepExplanation` and `CodePane` components, not a stock photo or mock illustration), (4) the limits, stated plainly (public, TS/JS, up to 200 source files in `src/`, `app/`, `lib/`).

**Primary action:** "Show me the tour" (submit).

**v2 composition (landing):** grid of 12 columns inside the 1280 px container. Left, columns 1 to 6: eyebrow pill, headline, lede, field, helper text. Right, columns 7 to 12: the real `ExampleStep` inside a layered **app-frame** (glass shell, inner panel, header row "pmndrs/zustand, Step 2 of 8"), with two faded copies of the frame stacked behind it for depth, a one-time border sweep and a soft indigo halo. Behind everything: a faint masked grid and a radial glow (opacity caps in Visual direction). Entrance: children rise 14 px in a 90 ms stagger, movement only. Below the hero, "How it works" and "What it can read" keep their v1 content as hairline cards (level 1), equal edges. (v2 polish, orchestrator browser pass on 2026-11-15, under the owner's "iterate until clean" request: the v1 left column was mostly empty at 1440, so each section now opens with a short intro block (mono eyebrow "Pipeline" / "Scope", h2, one-sentence lede) above a full-width grid: the four stages as four cards in a row, the four limits as a 2 × 2 grid, each card with a 40 px lucide icon tile; the "Paste a repository" link follows the limits grid. "Usually under a minute" in the stages lede is backed by the production smoke runs: 19.9 s, 31 s and 41.7 s for 15, 100 and 189 files. The sections are not forced to a full screen: at that height they read as sparse.) Sections after the hero have no animation except the 2 px hover lift. The other two variants, A (centred, frame rising from the fold) and C (the tour drawn as a lit path), are in Prototype.

**Content** (the `design-taste-frontend` skill decides composition; plain, specific copy, no filler):

- (v2) Eyebrow pill above the headline: "Free" (accent) "No account, public repositories". True per the spec, no fake metric.
- Headline: "Know where to start reading any TypeScript repo." ((v2) "any TypeScript repo." carries the accent gradient.)
- Subline: "Paste a public GitHub repository. Get a guided tour of 5 to 10 files, from the entry point to the core, with the code next to the explanation."
- Field label (visible, not placeholder-only): "GitHub repository URL". Placeholder: `https://github.com/owner/repo`. Helper text under field: "Public TypeScript or JavaScript repositories with up to 200 source files in `src/`, `app/` or `lib/`."
- Button: "Show me the tour".
- Example link (one-click, fills the field, does not submit): "Try an example: <owner/repo>" (owner picks a known-good repo; Open question 5).
- A short "How it works" strip with the 4 real stages (Download, Read the structure, Summarise files, Compose the tour). No testimonials, no fake metrics, no pricing.
- Footer: "Code is analysed with Claude. Tours are cached per commit. No account, no personal data stored." (Matches the spec: only public repo content and tours are stored.)

**States**

| State | What the Contributor sees |
|---|---|
| First use / idle | Field empty, button enabled, helper text visible. Focus is NOT auto-placed in the field on load (avoids scroll jump and SR confusion); the skip link and field are first in tab order. |
| Typing | No validation while typing. Validation on submit only (avoids red flashes on partial paste). |
| Invalid URL | Field gets `aria-invalid`, border plus an icon plus text error under it (not colour alone), focus moves to the field, error linked with `aria-describedby`. Copy below. Value kept. |
| Submitting / cache lookup | Button shows spinner and the label "Checking...", field `readonly`, form `aria-busy`. Normally under 1 s. |
| Cached instant load | Panel: "Opening your tour..." with the repo name and commit. Navigates as soon as ready. No progress stages shown (nothing to wait for). |
| Progress | See component `AnalysisProgress`. Replaces the form in place; shows repo, 4 stages, a Cancel link ("Cancel and edit URL"). |
| Refusal (x7) | `RefusalAlert` above the field, field restored with the previous value, focus on the alert heading. See copy table. |
| Failure | `FailureAlert` with Retry and Edit URL. |
| Rate-limited | Refusal variant with the retry time. Submit button disabled until that time, with the reason in text, not just disabled styling. |
| Offline / slow | If the request cannot be sent: failure state "You seem to be offline" with Retry. If stage 3 or 4 takes longer than 60 s: an extra line appears "This one is taking longer than usual. Large repositories can take a couple of minutes." (no cancel of server work implied). |
| Theme (v2) | One dark theme, always, whatever the system preference. No toggle. (Replaces the v1 light and dark rows.) |
| New analysis from the bar (v2) | The bar's "New analysis" scrolls to the top and focuses the hero field; `Ctrl K` / `⌘K` does the same. No dialog on this screen. |
| Empty / destructive / permission denied | Not applicable (no data lists, no irreversible action, no accounts). "Cancel and edit URL" abandons the client wait only and needs no confirmation. |

**Copy: validation and refusals** (what happened + why + what to do; all English, no jargon, same terms as the glossary: "guided tour", "tour step", "source file")

| Case | Heading | Body | Actions |
|---|---|---|---|
| Not a GitHub repo URL (client + server, before any network call) | "That doesn't look like a GitHub repository URL" | "Paste a link like https://github.com/owner/repo. Links to a branch (/tree/main) work too." | none; field refocused |
| Private or not found | "We can't see that repository" | "It is private, or it doesn't exist. Check the spelling, or try a public repository. Private repositories aren't supported yet." | Edit URL |
| Not TypeScript/JavaScript | "This isn't a TypeScript or JavaScript project" | "For now, tours only work for TypeScript and JavaScript repositories. Other languages are planned." | Edit URL |
| No `src/`, `app/`, `lib/` | "We couldn't find the code" | "This repository has no `src/`, `app/` or `lib/` folder, and those are the only folders we read for now. Monorepos with `packages/*` aren't supported yet." | Edit URL |
| Over 200 source files | "This repository is too large for now" | "It has {n} source files in `src/`, `app/` and `lib/`. Tours are limited to 200 so they stay accurate and free. Try a smaller repository." | Edit URL |
| Fewer than 3 source files | "This repository is too small for a tour" | "It has {n} source files in `src/`, `app/` and `lib/`. A tour needs at least 3 to be useful. Try a larger repository." | Edit URL |
| Over cost budget | "We can't analyse this one within our budget" | "Its files are too big to summarise within our per-tour cost limit. Try a smaller repository." | Edit URL |
| Daily IP limit | "You've reached today's limit" | "Each visitor can generate 10 new tours a day. You can generate another at {local time} ({relative, e.g. in 3 hours}). Tours you've already opened still load instantly." | none (submit disabled until then; an already-cached repo still works, so submit stays enabled when the URL is cached; see note) |
| Global daily cap | "We've reached today's capacity" | "This is a free service with a daily budget, and it's used up for today. Try again tomorrow, or open a tour that was already generated." | none |
| Failure (transient, or tour failed validation twice) | "Something went wrong while building the tour" | "That's on us, not your repository. Nothing was saved. Try again; if it keeps happening, try later." | Retry (primary), Edit URL |
| Offline | "You seem to be offline" | "Check your connection, then try again." | Retry |

Note on rate limit and cache: cache hits don't count (spec). The UI therefore never disables submit for a rate-limited visitor before the server answers; it shows the refusal after submit if the repository is uncached. The "disabled until {time}" idea is dropped; the refusal stays visible and the field stays editable so a cached repository can still be tried.

**Copy: progress stages** (4, exactly the spec's wording order)

1. "Downloading the repository"
2. "Reading the structure"
3. "Summarising files"
4. "Composing your tour"

Panel heading: "Building your tour of {owner}/{repo}". Each stage shows one of: pending, in progress, done, with an icon plus a visually-hidden word ("pending", "in progress", "done"). Stage 3 may show a count if the architecture streams it ("12 of 48 files"); optional.

### Screen 2: Tour page (`/tour/<owner>/<repo>/<sha>`)  (restyled in v2)

**Purpose:** read the tour step by step with the code beside the explanation. **Stories:** 11 to 24, 26 to 28, 28a.

**Page regions, in DOM and tab order**

1. Skip link: "Skip to tour content".
2. (v2) Navigation bar (landmark `banner`, from the root layout, see "Navigation bar"): product mark (link to `/`), `{owner}/{repo}` chip (link to the repo on GitHub), commit chip (short SHA linking to the commit; full SHA in the accessible name), "Copy link", "New analysis". v1 had a tour-only header with the same items but no "New analysis".
3. Step navigation (`nav`, "Tour steps"): the stepper and the "All steps" button.
4. Main (`main`): the step view (`StepExplanation` + `CodePane`).
5. Step controls: Previous / Next (bottom of explanation on desktop, sticky bottom bar on mobile).

**Hierarchy on a tour step (desktop; unchanged by v2):** (1) the file path as the `h1`/`h2` heading, (2) "Step N of M" and the role sentence, (3) code on the right, (4) the "Why now" paragraph, (5) GitHub link and controls.

**Primary action:** "Next step".

**Layout**

Desktop and tablet landscape (>= 1024 px): two columns under the header and stepper. Left: `StepExplanation`, fixed width 40% (min 360 px, max 520 px), scrolls with the page. Right: `CodePane`, remaining width, `position: sticky; top` under the stepper so the code stays in view while a long explanation is read; its own vertical scroll for long files, height `calc(100dvh - header - stepper - 16px)`.

Below 1024 px (tablets portrait, phones, and any 400% zoom state, WCAG 1.4.10): single column. Order: step heading and role, "Why now", the code (full width, fixed max height 70dvh, own vertical and horizontal scroll), then the GitHub link. Previous / Next live in a sticky bottom bar. Stepper numbers are hidden and replaced by a compact "Step 3 of 8" plus the "All steps" button.

No prototype variants were built: the spec fixes "explanation beside code", and the mobile question is a standard reflow decision with a clear default, not an open layout; with a 2-day deadline a prototype costs more than the decision is worth. The alternative (tabs "Explanation / Code" on mobile) is recorded as Open question 1 with a recommendation, and can be prototyped on request.

**States**

| State | What the Contributor sees |
|---|---|
| Overview (step 0, ideal) | Heading "Overview of {repo}". Text: what the project does, its main parts as a short list (each part names a folder or file, plain text), and "This tour has {M} steps." Primary button "Start the tour". The right column shows, instead of code, a compact list of the M steps (number, file path, role in 6 words max), each a button; on mobile this list follows the overview text. |
| Step, ideal | As described above. |
| First step | On step 1, Previous (labelled "Overview") goes back to the Overview, so Previous is never disabled except on the Overview itself. |
| Last step | Next replaced by "Finish" -> shows a closing line "That's the tour. Pick a file, then open it on GitHub to start your contribution." plus buttons "Back to step 1" and "Analyse another repository". |
| Loading (step switch) | Steps are all already in the page payload (a tour is 5 to 10 steps), so no loading state per step. Code highlighting is done server-side; before hydration the plain preformatted code is already visible. A skeleton exists only for the route's first load (`loading.tsx`): header skeleton, explanation lines, code block skeleton, `aria-busy`. |
| Cached instant load | Identical to ideal; no banner. The commit badge is always shown, so freshness is visible. |
| Long file | Code pane shows the first 500 lines, then a notice row inside the pane: "Showing the first 500 of {n} lines. View the full file on GitHub." (Open question 4). |
| Very wide line | Horizontal scroll in the code pane, no wrapping, line numbers stay put (sticky left). |
| Error: tour not found (v2: with the nav bar) | Page: "We couldn't find that tour" / "The link may be wrong, or the tour may have been removed." Button "Analyse a repository". |
| Error: unexpected render failure (v2: with the nav bar) | Error boundary: "Something went wrong showing this tour" / "Reload the page. If it keeps happening, analyse the repository again." Buttons "Reload", "Go to the landing page". |
| Offline / slow | Tour is static once loaded, so reading works offline. Only "Copy link" and navigation to GitHub need nothing special. If the first load hangs, the browser's own error page applies; no custom handling. |
| Link copied | Button label changes to "Link copied" for 3 s (icon plus text) and a polite live region announces it. |
| Empty / partial / permission denied / destructive | Not applicable. A tour with fewer than 5 or more than 10 steps is never shown (validated upstream); the UI renders whatever count it receives (1 to 10) without special states. |
| Theme (v2) | One dark theme. The code pane uses `--code-bg` and the single Shiki theme. (Replaces the v1 light and dark row.) |
| Visual treatment (v2) | Calm: no gradient text, no glow except focus, the current step chip and the primary button; the code pane is the only elevated surface; the explanation column has no card. |
| Reduced motion | Step change has no slide animation by default; with no preference, a 150 ms fade of the explanation only. (v2) The global reduced-motion rule also removes every hover lift and glow animation. |

**Copy: tour page**

- Overview heading: "Overview of {repo}". Meta line: "{M} steps · analysed at commit {sha7}". Start button: "Start the tour". Steps list heading: "Steps in this tour".
- Step meta: "Step {n} of {M}". Sections within a step (each an `h3`): "Role in the project", "Why read it now". Link: "View {path} on GitHub" (opens in a new tab; text adds "(opens in a new tab)" visually hidden).
- Buttons: "Previous", "Next", "Start the tour", "Back to overview" (only appears as Previous on step 1: label "Overview"), "All steps", "Copy link", "Analyse another repository".
- Commit badge accessible name: "Analysed at commit {full sha}. Opens the commit on GitHub." Tooltip is not used; the full SHA is the link title only for pointer users and the accessible name carries it for the rest.
- Keyboard hint (small, under the controls on desktop only, hidden on touch): "Tip: use the left and right arrow keys to move between steps."

## Navigation bar (v2, new)

**Stories:** 28a (navigation on every screen), 20, 21, 26, 28. **Why it exists:** a Contributor who finishes or abandons a tour should never need the browser's Back button, and should be able to try a second repository without leaving the one being read.

### Where it appears

On every route, rendered once in the root layout: landing, tour page (including its `loading.tsx` skeleton), tour not-found and the tour error boundary. It is the `banner` landmark; the tour page no longer has its own header. Sticky at the top, height 56 px (`--header-h: 3.5rem`, same value as v1, so the sticky stepper and `scroll-padding` keep working).

### Contents

| Position | Landing | Tour page, 640 px and up | Tour page, below 640 px |
|---|---|---|---|
| Left | Product mark (logo square plus "Guided tour"), a link to `/` | Same, plus a divider and the **context**: `owner/repo` chip (link to the repository on GitHub, new tab) and commit chip `9fed2eb` (link to the commit, full SHA in the accessible name) | Logo square only (accessible name "Guided tour, home"), then the `owner/repo` chip, truncated with an ellipsis, full name in `title` and accessible name |
| Right | "How it works" (ghost link to `#how`, hidden below 640 px), **New analysis** (primary) | "Copy link" (ghost button), **New analysis** (primary) with a `Ctrl K` / `⌘K` hint | "Copy link" icon button, **New analysis** icon button (plus sign) |
| Elsewhere | The commit moves into the meta line above the step heading: "Step 3 of 8 · 9fed2eb" (link) | n/a | |

The visible text collapses to an icon below 640 px, but the label stays as visually-hidden text, so the accessible name is unchanged. The prototype's first draft hid it with `display: none` and axe reported `button-name` on both buttons; the fix is recorded as audit finding 9.

### The "New analysis" decision

Chosen: **a command-palette-style dialog** (prototype variant A), opened by the "New analysis" button or `Ctrl K` / `⌘K`. Rejected: an inline URL field in the bar (B) and a dropdown panel (C).

| | A. Dialog (chosen) | B. Inline field in the bar | C. Dropdown panel |
|---|---|---|---|
| One pattern for every width | Yes: centred card from 640 px up, top-anchored card below | No: the field cannot fit below 640 px, so it needs the dialog anyway | Mostly: becomes a full-width panel on phones |
| Visible label (3.3.2) and room for refusals | Yes, the same `UrlForm` fits with its label, helper text, progress and refusal alerts | No: a bar field has no room for a visible label, a helper text or a multi-line refusal | Yes |
| Keeps the bar quiet (calm tour page) | Yes: one button | No: a 26 rem field competes with the repo and commit chips; at 1024 px the bar gets crowded and needed a second row for the context | Yes |
| Focus handling | Native `<dialog>` with `showModal()`: focus trap, Esc, inert background, focus returns to the trigger, all for free; same mechanism as the "All steps" sheet already built | A search landmark, but nothing to trap | A non-modal popover: needs hand-written Esc, outside-click and focus return, and it can cover the code the reader is looking at |
| Showcase value | A familiar developer idiom (`Ctrl K`) | Low | Low |

Behaviour of the dialog:

- It hosts the **same `UrlForm`**, with the same status machine, copy tables and refusals as the landing: the analysis lifecycle (idle, checking, analysing, refused, failed, offline) happens inside the dialog. Only success navigates, and the dialog closes on navigation.
- Closing the dialog (Esc, the scrim, or the "Close" button) while analysing abandons the client wait, exactly like "Cancel and edit URL" (no confirmation: nothing is lost, the server keeps working and caches the result). The typed URL is kept for the next open in the same page session (3.3.7).
- Title "Analyse a repository", subline "Paste a public GitHub URL. Your current tour stays one click away." (the second sentence only on the tour page; on the landing the button does not open a dialog, see below).
- Footer line: "Try an example: honojs/hono" on the left (fills the field, does not submit), "Esc to close" on the right (hidden on touch).
- Opening focuses the field. The dialog has `aria-labelledby` pointing at its title.
- The shortcut is `Ctrl K` or `⌘K` (a modified key, so WCAG 2.1.4 does not apply). It is advertised with `aria-keyshortcuts="Control+K Meta+K"`; the visible hint shows `⌘K` on Apple platforms and `Ctrl K` elsewhere, decided after mount to avoid a hydration mismatch (render nothing until then). It calls `preventDefault` so the browser's own `Ctrl K` does not fire. The step arrow keys are ignored while the dialog is open (they already ignore dialogs).
- On the **landing**, the "New analysis" button does not open a dialog: the field is already the hero. It is an in-page link to `#repo-url` that scrolls to the top and moves focus to the hero field. `Ctrl K` does the same there.
- On the not-found and error pages, the button opens the dialog (same as the tour page, without the context chips).

### Mobile (below 640 px)

- One 56 px bar, never two rows: `[logo] [owner/repo chip ........] [copy] [+]`. Every control is 44 × 44 CSS px or larger. The commit leaves the bar and shows in the step meta line.
- The dialog is a card anchored to the top of the viewport with a 12 px margin (not the bottom, so the on-screen keyboard does not cover the field), full width minus 32 px, with the primary button full width under the field. It scrolls internally if a refusal makes it taller than the viewport (`max-height: calc(100dvh - 1.5rem)`).
- The bottom step controls on the tour page are unchanged (sticky 64 px bar). The dialog and the bar never overlap it because the dialog is modal.

### States

| State | What the Contributor sees |
|---|---|
| Idle | Bar as described. The primary button has a soft glow. |
| Hover / press | Buttons step one tone lighter on hover and move 1 px down on press; chips and the mark brighten their border. |
| Focus | 2 px ring in `--ring` with a 2 px offset in `--background`, plus a soft 18 px glow (the glow is decoration, the ring is the indicator). |
| Scrolled | The bar is already translucent (`rgb(6 7 11 / 0.72)` plus `backdrop-filter: blur(14px)`); content scrolling under it stays legible because the fill is at least 72% opaque and text contrast is computed against the opaque `--background`. Browsers without `backdrop-filter` get the same fill, still opaque enough. |
| Dialog open | Scrim `rgb(3 4 8 / 0.7)` with a 6 px blur, card on `--surface-2`, background inert. |
| Dialog analysing / refused / failed / offline | The `UrlForm` states, inside the card. |
| Link copied | "Copy link" becomes "Link copied" with a check icon for 3 s; the polite status region (one, in the layout) announces it. |
| Tour not found / render error | Bar without context chips and without "Copy link". |
| Loading (`loading.tsx`) | Bar is static, so it is already there; the context chips are available because they come from the URL. |
| Empty / permission denied / destructive | Not applicable. |

### Copy

Mark: "Guided tour". Buttons: "New analysis", "Copy link", "Link copied", "How it works". Home link accessible name on narrow screens: "Guided tour, home". Dialog: title "Analyse a repository"; subline as above; field label "GitHub repository URL" (same as the landing); button "Show me the tour"; helper "Public TypeScript or JavaScript repositories, up to 200 source files."; close button "Close" (needed for touch, 44 px); footer as above.

### Accessibility notes specific to the bar

- Landmark `banner` with a `nav` inside it labelled "Site"; the tour stepper stays a separate `nav` labelled "Tour steps". Skip link ("Skip to content") stays the first tab stop, before the bar.
- Tab order: skip link, mark, repo chip, commit chip, Copy link, New analysis, then the stepper.
- The repo and commit chips are links with the existing accessible names ("(opens in a new tab)" visually hidden).
- All five bar controls are at least 44 px high (the repo and commit chips are 32 px high on desktop, above the 24 px minimum, and 44 px of tappable height below 640 px through padding).
- Sticky bar and `scroll-padding-top` stay in sync through `--header-h` (2.4.11).

## Components

**v2 summary:** the component set from v1 is kept. Added: `SiteNav`, `NewAnalysisDialog`, `CopyLinkButton`. Modified: `Button` (variants), `CodePane`, `StepNav` (styling only), `TourView` (header removed), `ExampleStep`. No new third-party library; the only new dependency is the `geist` font package (self-hosted through `next/font/local`).

**What exists in the repo today** (inventoried before designing): shadcn `Button`, `Input`, `Label` under `src/components/ui/`; custom `UrlForm`, `AnalysisProgress`, `RefusalAlert`, `OpeningTour`, `CodePane`, `InlineText`, `TourView` (stepper, "All steps" as a native `<dialog>`, header, controls inside it), `landing/ExampleStep`. v1 named shadcn `Alert`, `Badge`, `Separator`, `Skeleton`, `Sheet`; they were not added (custom or native elements were used instead), and v2 does not add them either. **No shadcn component needs to be added for v2**: the dialog is a native `<dialog>` with `showModal()`, the same technique `TourView` already uses for "All steps", which gives the focus trap, Esc and inert background without Radix. (If the team prefers shadcn's `Dialog`, it is a drop-in with the same behaviour and adds `@radix-ui/react-dialog`; not recommended for one dialog.)

Reuse as is: `UrlForm`, `AnalysisProgress`, `RefusalAlert`, `OpeningTour`, `InlineText`, `Label`, `Input`. Their markup keeps working; only their colours change through the tokens (their classes already use `border-input`, `text-muted-foreground`, `bg-background`, `text-destructive`). Not used: `Tooltip` (hover-only info), `Progress` with a percentage, `Toaster`, `ScrollArea`, as in v1.

| Component | Status | Why | Props in plain language | States |
|---|---|---|---|---|
| `SiteNav` (client; in the root layout) | new (v2) | The persistent bar for story 28a | none: it reads the pathname and, on `/tour/<owner>/<repo>/<sha>`, parses the context from it (the same validated shape the route accepts); the landing variant shows "How it works" | landing, tour (with context), not-found/error (no context); wide, narrow (below 640 px) |
| `NewAnalysisDialog` (client; child of `SiteNav`) | new (v2) | Start a new analysis without leaving the page | open state is internal; hosts `UrlForm` (reuse); a `Ctrl K` / `⌘K` listener | closed, open idle, open analysing, open refused / failed / offline |
| `CopyLinkButton` (client) | moved from `TourView` and restyled | The copy-link logic now lives in the bar; the code (clipboard, 3 s "Link copied", announcement) is unchanged | none | default, copied, copy failed ("Couldn't copy the link. Copy it from the address bar." announced) |
| `Button` | modified (v2) | New look from tokens | variants `default` (accent gradient fill, dark text, glow), `outline` (glass: `border-strong`, 4% white fill), new `ghost` (no border, muted text, 6% white on hover); sizes: default 44 px high, `sm` 32 px for the stepper | default, hover, active (1 px down), focus-visible (ring plus glow), disabled (50% opacity, still readable, never the only explanation), loading (spinner) |
| `CodePane` | modified | Single colour per token, new surface | same as before; `lines: { text, color }[][]` | ideal, truncated, skeleton |
| `ExampleStep` | modified | Wrapped in the app-frame (outer glass shell, inner panel, header row with the repo and "Step 2 of 8"); content still real components | none | ideal |
| `TourView` | modified | Own header removed (the nav replaces it); the stepper row stays sticky under the bar; explanation and code keep their layout | unchanged | unchanged |
| `StepNav` (stepper inside `TourView`) | modified | Styling only | unchanged | current (gradient fill, glow, `aria-current`), visited (check icon in `--success` plus hidden "visited"), upcoming (outline `--input`), focus |
| `StepControls`, `StepExplanation`, `CommitBadge`, `LiveAnnouncer` | as v1 | `CommitBadge` becomes the commit chip inside the nav | unchanged | unchanged |

Behaviour details that are easy to get wrong:

- `CodePane` renders each line as a `<span class="line">` with the line number from a CSS counter (`::before`, `user-select: none`), so copying code does not copy numbers. Tokens are spans with one CSS variable colour (`--tok`); the text is inserted as text nodes. HTML-looking content in a repository is escaped. Unchanged from v1 except that the dual-colour variables and the `prefers-color-scheme` rule are gone.
- The code region is `role="region"`, `aria-label="Code of {path}"`, `tabindex="0"`.
- `StepExplanation` renders model text as plain paragraphs with only the `code` allow-list.
- The nav context is derived from the URL, never from model text, so nothing untrusted reaches the bar (T1, T4). `owner` and `repo` are rendered as text nodes; hrefs are built server-side or from the same regex-validated params the route uses.
- There is exactly one `role="status"` region for the whole app. The nav's "Link copied" message and the tour's step announcements both go through it (lift `LiveAnnouncer` into the layout, or give the nav its own and keep the tour's; either is fine as long as each message is announced once).
- Style the scrim with `dialog::backdrop` (dark 70% fill plus a 6 px blur). `showModal()` puts the dialog in the top layer, so no parent's `overflow` or `transform` can clip it.

## Visual direction (v2)

Replaces the v1 light and dark system. Owner decision 2026-11-15: **dark only** (one theme, no light theme, no toggle, system preference ignored) and an **expressive showcase** style: modern, refined, ergonomic, not cluttered. The landing is expressive; the tour page is a calm reading tool where the code is the star.

### Principles of the look

1. **Depth from layered surfaces, not from decoration.** Three surface levels (page, card, raised) separated by a hairline border and shadow, never by heavy colour.
2. **Light is information.** Glow appears only on the primary action, the focused control, the current step and the hero. Everything else is flat.
3. **One accent family.** Indigo to violet (`--primary` to `--primary-2`), used as a gradient only on the primary button, the logo square, the headline emphasis and the current step chip.
4. **Expressive where nobody is reading code.** Hero, buttons and the dialog carry the style. The explanation column on the tour page has no card, no gradient and no animation beyond the 150 ms fade; the code pane is the only elevated object there.

### Tokens (all dark, `:root`, `color-scheme: dark`)

Ratios are WCAG 2.2 relative-luminance contrast, computed from the hex values (script in the designer's scratchpad, results restated here); the implementer re-checks with axe in Playwright (axe cannot evaluate text over gradients and backdrop blur, it reports them as "incomplete", so the worst-case blends below are computed by hand).

| Token | Value | Role | Contrast |
|---|---|---|---|
| `--background` | `#06070B` | page | n/a |
| `--surface-1` | `#0D0F16` | cards, field, "How it works" items | n/a |
| `--surface-2` | `#141722` | dialog, popover, raised | n/a |
| `--code-bg` | `#0A0C12` | code pane | n/a |
| `--foreground` | `#F2F4FA` | body text, headings | 18.3 on background, 17.4 on surface-1, 16.3 on surface-2, 17.8 on code |
| `--muted-foreground` | `#A3A9BC` | meta lines, helper text, step meta | 8.6 on background, 8.2 on surface-1, 7.6 on surface-2, 8.3 on code |
| `--muted-hero` | `#BCC1D1` | lede, eyebrow and helper text that sit over the hero glow | 6.7 on `#372A75` (two glow layers), 5.3 on `#304084` (all three overlapping) |
| `--primary` | `#A5B4FC` | links, focus ring, check icons, route dots | 10.1 on background, 9.6 on surface-1, 9.0 on surface-2, 9.8 on code, 6.0 on `#372A75`, 4.8 on `#304084` |
| `--primary-2` | `#C4B5FD` | second stop of the accent gradient | 10.9 on background |
| `--primary-foreground` | `#0A0B12` | text on the primary fill (gradient ends and middle) | 9.9 on `--primary`, 10.6 on `--primary-2`, 10.2 mid-gradient, 13.2 on the hover fill `#C7D2FE` |
| `--border` | `rgb(255 255 255 / 0.08)` | card and bar hairlines | decorative, never the only boundary of a control |
| `--border-strong` | `rgb(255 255 255 / 0.14)` | frames, chips, secondary buttons | decorative |
| `--input` | `#7C839C` | URL field border (the control boundary) | 5.1 on surface-1, 4.8 on surface-2 (needs 3:1) |
| `--ring` | `#A5B4FC` | focus indicator: 2 px ring, 2 px offset | 10.1 against the background it sits on (needs 3:1) |
| placeholder | `#8B91A6` | field placeholder | 6.1 on surface-1 |
| `--destructive` | `#FCA5A5` | refusal and error icon and heading | 10.6 on background, 10.1 on surface-1, 9.4 on surface-2; always with an icon and words |
| `--success` | `#86EFAC` | visited-step check, "Link copied" | 14.3 on background, 13.4 on the chip fill; always with an icon or words |
| gutter numbers | `#7D8499` | code line numbers (decorative, CSS counter) | 5.2 on code |
| `kbd` on primary | `#0A0B12` on `rgb(10 11 18 / 0.12)` over the fill | `Ctrl K` hint inside the primary button | 8.7 (the prototype's first draft used the muted grey here and failed) |

Radius: 12 px (`0.75rem`) on buttons and chips, 16 px (`1rem`) on the field, cards and code pane, 20 px (`1.25rem`) on the dialog; chips and eyebrow are pills. Spacing stays on the 4 px Tailwind grid.

**Glow rule (the one that protects contrast):** any decorative light behind text (hero aurora, glow, beam) is composited at no more than the opacities below, so the brightest place text can sit is `#304084` (all three layers overlapping, which the layout avoids: the layers are blurred and spread apart). There `--foreground` is 8.7, `--muted-hero` 5.3 and `--primary` 4.8, but `--muted-foreground` is only 4.1: **over the glow use `--muted-hero`, never `--muted-foreground`.** If an implementer raises these opacities, re-compute; do not rely on axe.

| Layer | Colour | Max opacity |
|---|---|---|
| Aurora 1 | `#4F46E5` | 0.30 |
| Aurora 2 | `#8B5CF6` | 0.24 |
| Aurora 3 | `#0EA5C6` | 0.18 |
| Hero radial glow | `#6366F1` / `#8B5CF6` | 0.30 / 0.12 |

### Elevation

| Level | Use | Treatment |
|---|---|---|
| 0 | page | `--background`, with one static radial indigo wash at the top of the tour page (`rgb(99 102 241 / 0.16)`, 60% × 40% ellipse, `background-attachment: fixed`) |
| 1 | cards, field, "How it works" items, code pane | `--surface-1` (code: `--code-bg`), 1 px `--border-strong`, `rounded-2xl` |
| 2 | app-frame (the landing's product proof), dialog | vertical white gradient 6% to 2%, 1 px `--border-strong`, shadow `0 50px 120px -30px rgb(0 0 0 / 0.9)` plus an indigo halo `0 0 120px -30px rgb(129 140 248 / 0.4)` |

The app-frame is a layered surface: an outer glass shell with a 6 px padding and an inner `--surface-1` panel, so the real tour step inside reads as a screen in a device.

### Type

Self-hosted **Geist Sans** and **Geist Mono** (variable fonts) through `next/font/local` from the `geist` npm package. No `<link>` to a font host and no `@import`, so the existing CSP (`default-src 'self'`) holds with no change: the font files are served from `/_next/static/media`. Scale unchanged from v1 for the tour page (16 px body, 18 and 20 px role, 20 px mono `h1`, 14 px code, line-height 1.6 and 1.5, measure 65 ch). Landing headline: fluid `clamp(2.5rem, 5.6vw + 0.4rem, 4.5rem)`, weight 650, tracking `-0.035em`, line-height 1.02, with the second half of the sentence ("any TypeScript repo.") in the accent gradient (`#FFFFFF` to `--primary` to `--primary-2`, clipped to the text; its lightest colours still pass 4.5:1 on the glow). Section headings 30 to 36 px, weight 600, tracking `-0.02em`. Eyebrow, helper and meta text 13 to 14 px, never below.

### Code highlighting

Shiki stays server-side and returns tokens, never HTML. **Single theme `catppuccin-mocha`** (was: dual `github-light-high-contrast` and `github-dark-high-contrast`). Measured on `--code-bg` (`#0A0C12`): all 17 foreground colours the theme defines pass 4.5:1; the lowest is the comment colour `#9399B2` at 6.9:1, the default text `#CDD6F4` at 13.5:1. The other dark themes tested failed on comments or one accent colour: `github-dark` (comments 4.1), `vitesse-dark` (3.4), `tokyo-night` (2.9), `night-owl` (4.1), `dracula` (4.2), `one-dark-pro` (comments 3.2 across the whole theme), `min-dark` (4.1). `github-dark-high-contrast` also passes (9.2 minimum) and stays the fallback if the owner prefers the plainer palette. The e2e contrast test on a fixture file stays as the safety net. With one theme, a token carries one colour: `{ text, color }`, and the media-query switch in CSS disappears.

### Shape and density

- **Landing:** expressive. Aurora or glow behind the hero, a faint grid masked to fade out, the gradient headline, a glowing primary button, a glass app-frame. One section per screen (hero, how it works, what it can read), equal left and right edges (the existing 1280 px container).
- **Tour page:** calm. No gradient text, no aurora, no card around the explanation. The code pane is the only elevated object: `--code-bg`, `--border-strong`, `rounded-2xl`, a header row (path and line count). The current stepper chip uses the accent gradient with a soft glow and `aria-current`; visited steps keep their check icon and turn `--success`.
- **Overview:** the "Steps in this tour" list becomes level-1 rows (number chip, mono path, label) with a 2 px lift and a brighter border on hover.
- **Focus and primary actions:** every focusable control shows the 2 px ring plus an 18 px soft glow in `--ring` at 35%; the primary button carries a permanent `0 8px 28px -6px rgb(129 140 248 / 0.55)` glow, stronger on hover.

### Motion (every item has a reduced-motion fallback)

| Item | Where | Behaviour | Duration | `prefers-reduced-motion: reduce` |
|---|---|---|---|---|
| Hero entrance | landing | children rise 14 px, staggered by 90 ms; **movement only, no opacity change**, so text keeps full contrast while axe or a user samples it | 600 ms each, once | no animation, final state |
| Ambient glow | landing | the hero glow breathes (scale 1 to 1.12) and the app-frame border sweeps once around | 5 s total, then still | no animation, static glow and border |
| Hover lift | cards, Overview rows | translate up 2 px, border brightens | 150 ms | colour change only, no movement |
| Button hover / press | all buttons | one tone lighter; press moves 1 px down | 150 ms | colour change only |
| Step fade | tour explanation | opacity 0 to 1 | 150 ms | none (unchanged from v1) |
| Spinner / stage indicator | analysis | rotation, linear | 1 s loop while working | static "in progress" glyph (unchanged) |
| Dialog open | nav dialog | none by default (instant); optional 120 ms scale from 0.98 | 120 ms | none |

No ambient animation loops for longer than 5 seconds: WCAG 2.2.2 (Pause, Stop, Hide) would otherwise demand a pause control for the glow and the border sweep. Under reduced motion all of the above reduces to a global rule: `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important } }` (the v1 rule for `[data-enter]` stays and is subsumed).

### Icons, CSP, performance

`lucide-react` stays. Everything above is plain CSS (gradients, `backdrop-filter`, `@property`, masks): no script, no image, no third-party URL, and style attributes are already allowed by `style-src 'unsafe-inline'`. No WebGL or shader: the page is a reading tool and the cost would not buy anything. `backdrop-filter` is limited to the 56 px bar and the dialog scrim.

## Accessibility

Target: WCAG 2.2 AA. The `design:accessibility-review` skill (which audits against 2.1 AA) was run mentally against the screens and each finding is folded in below; the 2.2 criteria it does not cover (2.4.11, 2.5.8, 3.3.7) are added explicitly. (v2) The skill's checks were applied to the v2 screens and to every prototype variant, combined with axe-core on the prototypes at 1440 and 390 px; findings 9 to 14 below are the new ones.

### How the baseline is met

- **Landmarks and headings:** `banner`, `nav` ("Tour steps"), `main`, `contentinfo`. One `h1` per page (landing headline; tour page: step file path, or "Overview of {repo}"). Sections inside a step are `h2`/`h3`, no skipped levels. Page `<title>` updates per step: "Step 3 of 8: src/lib/router.ts · {owner}/{repo} · Codebase navigator" (2.4.2).
- **Keyboard (2.1.1, 2.1.4, 2.4.3, 2.4.7):**
  - Tab order = DOM order above; skip link first. Visible 2 px focus ring on every control, never removed.
  - Stepper items and "All steps" are real buttons; the current item has `aria-current="step"`. Enter or Space activates.
  - Left / Right arrows go to the previous / next step. They are handled on the tour container only when focus is not inside the code region, a text field, or the "All steps" sheet, so arrows still scroll code horizontally. The shortcut is not a single printable character, so 2.1.4 is not triggered; every action also exists as a button.
  - "All steps" sheet: opens with Enter/Space, focus moves into it, Esc closes and returns focus to the trigger, Tab is trapped inside while open (standard Radix dialog).
  - Code region is focusable (`tabindex="0"`) with a label, so it scrolls with arrow keys, PageUp/PageDown.
- **Focus management on state changes:** 
  - Step change: focus moves to the step heading (`tabindex="-1"`) so the next Tab goes to the content, and the page scrolls to top on mobile. This avoids the common bug of focus staying on a Next button that is now off-screen or disabled.
  - Landing refusal or failure: focus moves to the alert heading; invalid URL: focus moves to the field.
  - Progress start: focus moves to the progress heading; on success, navigation lands focus on the tour `h1`.
- **Screen readers (4.1.2, 4.1.3):**
  - A single polite `role="status"` region announces: "Downloading the repository", then each stage change ("Reading the structure"...), "Tour ready", "Step 3 of 8: src/lib/router.ts", "Link copied". Stage text is announced once per change, not repeated.
  - Errors and refusals use `role="alert"` on the alert container (axe rejects it on a heading), with focus on the heading, only once on mount (not on every re-render).
  - Stage list is an `<ol>`; each item has hidden text for its state. Spinner is `aria-hidden`.
  - Stepper items are named "Step 3: src/lib/router.ts, visited". Line numbers are decorative (CSS counters), so code is read as the code. The code pane's accessible name gives the path.
  - External links announce "(opens in a new tab)".
- **Contrast and colour (1.4.3, 1.4.11, 1.4.1):** tokens above (v2: all computed in the Visual direction table, dark theme only, including worst-case blends over the hero glow). State is never colour alone: visited steps get a check icon, errors get an icon and text, the current step has a filled shape plus `aria-current`, links are underlined within text.
- **Target size (2.5.8, mobile 44 px):** all buttons and stepper items at least 44 x 44 on touch layouts, at least 32 x 32 on desktop (above the 24 x 24 minimum). Spacing between stepper items 8 px.
- **Reflow and zoom (1.4.10, 1.4.4, 1.4.12):** single column below 1024 px so 320 CSS px and 400% zoom work; only the code pane scrolls in two dimensions (permitted for code). All sizes in `rem`; no clipped text with user text-spacing overrides.
- **Focus not obscured (2.4.11):** the sticky bottom bar and sticky header get `scroll-padding` equal to their height so focused elements are never hidden under them.
- **Redundant entry (3.3.7):** the typed URL is preserved after every refusal, failure and cancel.
- **Errors (3.3.1, 3.3.3):** each says what is wrong and what to do (copy table), tied to the field with `aria-describedby`.
- **Preferences (v2):** `prefers-reduced-motion` respected through one global rule; `prefers-color-scheme` is deliberately ignored (owner decision: dark only), with `color-scheme: dark` so native scrollbars and form controls match; no autoplay media, no time limits (analysis waiting is not a user time limit, and Cancel is always available). Ambient decorative motion lasts at most 5 s, so WCAG 2.2.2 needs no pause control.
- **Navigation bar (v2):** `banner` with `nav aria-label="Site"`, the skip link stays first, every bar control is at least 44 px (32 px chips on desktop), icon-only buttons on phones keep a visually hidden label, the dialog is a native modal `<dialog>` (focus trap, Esc, focus returns to the trigger, `aria-labelledby`), the `Ctrl K` / `⌘K` shortcut uses a modifier key (2.1.4 does not apply) and every action also exists as a button.

### Audit findings and resolution

| # | Finding | Criterion | Severity | Resolution |
|---|---|---|---|---|
| 1 | Arrow-key navigation conflicts with scrolling code and with screen-reader browse mode | 2.1.1, 4.1.2 | Major | Handler ignores events from the code region, fields and dialogs; buttons always available; documented. |
| 2 | Focus left on a Next button that disappears (last step) or on scrolled-away content | 2.4.3 | Major | Focus moves to the step heading on every step change; last step swaps Next for Finish actions. |
| 3 | Syntax-highlight token colours often fail 4.5:1 | 1.4.3 | Major | Shiki high-contrast themes if any token fails; automated check on a fixture. |
| 4 | Sticky bottom bar can cover focused content | 2.4.11 | Major | `scroll-padding-bottom` equals bar height; tested with keyboard at 390 px. |
| 5 | Progress updates could flood a screen reader | 4.1.3 | Minor | One announcement per stage change, no percentage, no per-file announcements. |
| 6 | Two-column independent scroll breaks at zoom | 1.4.10 | Major | Single column below 1024 px; only code pane scrolls. |
| 7 | Stepper numbers alone say nothing | 2.4.6, 4.1.2 | Minor | Accessible name includes the file path; "All steps" lists paths visibly. |
| 8 | Disabled controls dropped from tab order hide why they're disabled | 3.3.2 | Minor | Previous is never disabled except on Overview; rate-limit state is text, not a disabled button. |
| 9 (v2) | Icon-only buttons in the bar had no accessible name at 390 px (label hidden with `display: none`); found by axe on the prototype | 4.1.2, 2.5.3 | Major | Label kept as visually hidden text; spec'd in "Navigation bar". |
| 10 (v2) | Muted text over the brightest hero glow measured 3.7:1 | 1.4.3 | Major | Glow opacity caps, new `--muted-hero` for text over glow, computed worst-case blends in Visual direction. |
| 11 (v2) | `Ctrl K` hint used muted grey on the light primary gradient | 1.4.3 | Major | Dark `--primary-foreground` on a translucent dark chip, 8.7:1. |
| 12 (v2) | Infinite ambient animation (aurora drift, border spin) with no way to pause | 2.2.2 | Major | Ambient loops are finite (5 s) and then static; entrance is movement only. |
| 13 (v2) | Axe cannot evaluate contrast over gradients and `backdrop-filter` ("incomplete" on every prototype page) | 1.4.3 | Minor | Hand-computed blends documented; the e2e check asserts the text colour tokens used over the glow rather than relying on axe alone. |
| 14 (v2) | A non-modal popover for "New analysis" would cover the code and need hand-built focus management | 2.4.3, 2.4.11 | Minor | Rejected in favour of the native modal dialog. |

### Remaining risks (accepted or for the implementer to verify)

- **Model text quality is outside design control:** very long role or "why" paragraphs hurt reading; the architect should cap lengths in the output schema (suggest role <= 280 chars, why <= 400). Layout tolerates more, scrolling the left column.
- **Code on mobile at 14 px with horizontal scroll** is a usability compromise, not a WCAG failure; mitigated by the GitHub link.
- **Screen-reader reading of code** is inherently poor; no fix beyond a clear name and the GitHub link.
- **Manual testing is still needed** with VoiceOver (Safari) and NVDA (Firefox); the skill's audit is design-level, and Playwright plus axe covers only about a third of issues.
- **Landing visual choices** made later by `design-taste-frontend` (motion, hero imagery, any shader) must be re-audited against this section; any decorative animation needs a reduced-motion fallback and a 5 s cap. (v2) The hero composition is now fixed by the prototype verdict; deviations need the glow-rule re-computation.
- **(v2) Gradient headline text** (`background-clip: text`) is invisible in forced-colors mode unless a fallback colour is set: add `@media (forced-colors: active) { .grad { color: CanvasText; background: none; -webkit-text-fill-color: currentColor } }`. Not exercised in the prototype; the implementer verifies it in Windows High Contrast or Chromium's forced-colors emulation.
- **(v2) `⌘K` / `Ctrl K` conflicts:** it overrides the browser's own `Ctrl K` (focus the search bar) in some browsers. Accepted: a button does the same, and the shortcut is documented in the button's `aria-keyshortcuts`.

## Prototype

v1: no variants. **v2: two open layout questions, three structurally different variants each**, static HTML with no build step, throwaway. Files live in `docs/features/guided-tour/design-v2/prototype/` (`hero.html`, `nav.html`, `base.css`, self-hosted Geist fonts, `shot.mjs`). They are in the working tree and not committed: per the prototype skill, commit that folder on a throwaway branch (suggested `prototype/guided-tour-v2`) and keep only `design-v2/*.png` and this file on main. Branch: none created yet.

**Run:** `python3 -m http.server 4173 -d docs/features/guided-tour/design-v2/prototype`, then open:

| Question | Variant | URL |
|---|---|---|
| Landing hero | A. Spotlight: centred copy, wide field, app-frame rising from the bottom, drifting aurora | `http://localhost:4173/hero.html?variant=a` |
| | B. Split: copy and form left, layered app-frame right with a border sweep and a halo | `http://localhost:4173/hero.html?variant=b` |
| | C. Route: type-led left, the tour drawn as a lit path of five files | `http://localhost:4173/hero.html?variant=c` |
| Navigation bar (on a tour step) | A. Command dialog | `http://localhost:4173/nav.html?variant=a` (add `&open=1` for the open state) |
| | B. Inline URL field in the bar | `http://localhost:4173/nav.html?variant=b` |
| | C. Dropdown panel | `http://localhost:4173/nav.html?variant=c` |

A floating bar at the bottom of each page switches variants; `Ctrl K` opens the dialog or panel. **Regenerate the screenshots:** `node docs/features/guided-tour/design-v2/prototype/shot.mjs` (Playwright, chromium, 1440 × 900 and 390 × 844).

**Screenshots** (all under `docs/features/guided-tour/design-v2/`): `hero-{a,b,c}-{1440,390}.png`, `nav-{a,b,c}-{1440,390}.png` (closed) and `nav-{a,b,c}-open-{1440,390}.png` (dialog or panel open). 18 files.

### Verdicts (recommendation, the choice is the owner's)

**Hero: recommend B (Split).** It is the only variant where everything the Contributor needs is above the fold at 1440 × 900: headline, field, button, helper text and a real tour step as proof. It keeps the composition the landing already has (copy left, `ExampleStep` right), so it is the cheapest to build and carries the least regression risk, while the layered frames, the one-time border sweep and the halo give the depth and glow the owner asked for. It stays calm enough that the code remains the star. Runner-up A: the most dramatic first impression (aurora, centred headline), but the proof is cut off by the fold at 1440 × 900 and the form sits in the middle of the screen, so it trades clarity for impact. C is the most original idea, but it shows file names and not code, which is the product's actual evidence, and it needs a new static component; its "route" motif could return later as the visual for "How it works".

**Navigation: recommend A (command dialog).** One pattern for desktop and phone, the same `UrlForm` with its label and refusals, native focus trap, and a bar that stays quiet. See the comparison in "Navigation bar". B needed a second bar row on the tour page to fit the context and truncated its own placeholder at 1440; below 640 px it falls back to the dialog anyway. C is a close second but is a non-modal popover that hides the code and needs hand-rolled focus management.

### Audit of the prototypes (what the checks found)

- axe-core (WCAG 2.0 to 2.2 A and AA tags) on every variant, at 1440 and 390 px, with reduced motion on: **no violations** after one fix. First run: `button-name` on the two icon-only buttons at 390 px in variants A and C, because the text label was hidden with `display: none`. Fixed in the prototype and in the spec (visually hidden text instead). `color-contrast` comes back "incomplete" on all of them (gradients and blur are not computable): covered by the hand-computed blends in Visual direction.
- Two contrast defects found by computing, not by axe, and fixed in the design: (1) muted text over the brightest aurora overlap was 3.7:1, so aurora opacities were capped and `--muted-hero` introduced; (2) the `Ctrl K` hint inside the primary button used the muted grey on the light gradient; it now uses the dark text colour (8.7:1).
- The first draft ran infinite ambient loops (aurora drift, border spin). That triggers WCAG 2.2.2; the loops are now finite (5 s) and static afterwards.
- The `design-taste-frontend` skill was used for its composition principles (one section per screen, equal edges, hero entrance plus one dealt moment, real product UI in one app-frame, plain copy, hover lift, effects only because this is a developer tool). Its node finish gate was not run: the prototypes are static explorations, and production composition goes through the implementer.

## Open questions

v2 questions resolved by the owner on 2026-11-15:

1. Landing hero: **B (Split)**.
2. "New analysis": **A (command dialog, `Ctrl K` / `⌘K`)**.
3. Code theme: **`catppuccin-mocha`**.
4. Accent: keep indigo `#A5B4FC` to violet `#C4B5FD` (recommended default, not contested).
5. Closing the dialog while an analysis runs abandons the client wait with no confirmation (recommended default).
6. Also in this pass (owner): the too-many-files refusal pluralises correctly ("1 source file", "2 source files").
7. For the implementer: verify the gradient headline fallback colour under Chromium forced-colors emulation.

Resolved in v1 (2026-11-15), still in force unless marked otherwise:

1. Mobile tour step: stacked, sticky Prev/Next bar. 2. Progress streamed as NDJSON, shown in place; navigation only on success (in the nav dialog too). 3. Step in the URL: `?step=N` with `replaceState`. 4. Long files: first 500 lines with a notice. 5. "Try an example" points to a cached evaluation repository. 6. **Superseded by v2:** no theme toggle is now "dark only, no toggle, system preference ignored" (owner decision). 7. Model text limits: `label` ≤ 60, `role` ≤ 280, `why` ≤ 400 characters; tour URL `/tour/<owner>/<repo>/<sha>`.

## Handoff

Restated as build specs after the v2 pass (v1 handoff generated with `design:design-handoff` on 2026-11-15; the orchestrator re-runs it after v2 approval). Where this section and the sections above differ, the sections above and `architecture.md` win. Stack: Next.js 16 App Router, Tailwind 4, shadcn-style `ui/` components, Shiki on the server, `lucide-react`, `geist` fonts through `next/font/local`. **Dark only; no `next-themes`, no theme toggle, no `prefers-color-scheme` branch anywhere.**

### Implementation map (v2 deltas against the repo as built)

| Where | Change |
|---|---|
| `src/app/globals.css` | Replace the `:root` and `@media (prefers-color-scheme: dark)` token blocks with the single dark block below; `color-scheme: dark`; delete the `.tok` media query (one colour per token); add `--surface-1`, `--surface-2`, `--primary-2`, `--muted-hero`, `--success`, `--border-strong`; replace the generic reduced-motion rule for `[data-enter]` with the global one in Motion |
| `src/app/layout.tsx` | Load Geist and Geist Mono with `next/font/local` (`import { GeistSans } from "geist/font/sans"`, `import { GeistMono } from "geist/font/mono"`), set their variables on `<html>`; export `viewport = { colorScheme: "dark", themeColor: "#06070B" }`; render `<SiteNav />` after the skip link; keep `<main id="main">` in the pages |
| `src/components/site-nav.tsx` (new), `new-analysis-dialog.tsx` (new), `copy-link-button.tsx` (moved) | As specified in "Navigation bar" and Components |
| `src/components/tour-view.tsx` | Remove its `<header>` (home link, repo link, commit link, Copy link); restyle the stepper; keep everything else |
| `src/components/ui/button.tsx` | New variants as in Components |
| `src/web/highlight.ts` | `THEMES` becomes the single `theme: "catppuccin-mocha"`; `CodeToken` becomes `{ text: string; color: string }`; read `token.color` instead of `htmlStyle` |
| `src/components/code-pane.tsx`, `landing/example-step.tsx`, `src/app/page.tsx` | New surfaces and hero per Screens and Visual direction |
| `e2e/` | Axe and contrast tests: drop the light-mode runs; add the nav (closed, dialog open, 390 px) and the tour at 1440 and 390 |
| `package.json` | `npm i geist` |

### Layout

| Region | Desktop (≥ 1024 px, `lg:`) | 640 to 1023 px | Below 640 px |
|---|---|---|---|
| Site nav | Sticky top, 56 px (`h-14`), translucent with `backdrop-blur-md`, `border-b border-border`; container `max-w-[1280px]` with the same edges as the page | Same, repo chip max 16 rem wide | Same height; `[logo] [repo chip, truncates] [copy icon] [+ icon]`, 44 px targets |
| Landing hero | 12-column grid, copy columns 1 to 6, app-frame columns 7 to 12, `min-h-[calc(100svh-3.5rem)]`, vertically centred | Single column, frame below the form | Same as 640 to 1023 |
| Tour stepper | Row of buttons sticky under the nav (`top-[var(--header-h)]`, 32 px targets, `gap-2`) | "All steps" button plus "Step N of M" text, not sticky | Same; the sha shows in the step meta line |
| Step body | Two columns, `gap-8`: explanation `clamp(360px, 40%, 520px)`; code pane fills the rest, sticky under nav and stepper, own scroll, `rounded-2xl` | One column: heading, role, why, code (`max-h-[70dvh]`), GitHub link | Same |
| Step controls | Bottom of the explanation column | Sticky bottom bar 64 px, `border-t`, 44 px targets | Same |
| Nav dialog | Centred, `w-[min(40rem,calc(100vw-2rem))]`, `top-[12vh]` | Same | Top-anchored with 12 px margin, `max-h-[calc(100dvh-1.5rem)]`, internal scroll, full-width button |

`--header-h: 3.5rem` and `--stepper-h: 3rem` are unchanged, so `scroll-padding-top` (4.5 rem below `lg`, 8 rem from `lg`) and the code pane `calc()` need no change.

### Design tokens used

```css
:root {
  color-scheme: dark;
  --radius: 0.75rem;
  --background: #06070b;
  --surface-1: #0d0f16;
  --surface-2: #141722;
  --code-bg: #0a0c12;
  --foreground: #f2f4fa;
  --muted-foreground: #a3a9bc;
  --muted-hero: #bcc1d1;
  --primary: #a5b4fc;
  --primary-2: #c4b5fd;
  --primary-foreground: #0a0b12;
  --border: rgb(255 255 255 / 0.08);
  --border-strong: rgb(255 255 255 / 0.14);
  --input: #7c839c;
  --ring: #a5b4fc;
  --destructive: #fca5a5;
  --success: #86efac;
}
```

Map each to `--color-*` in `@theme inline` as the current file does, plus `--font-sans: var(--font-geist-sans)` and `--font-mono: var(--font-geist-mono)`. The accent gradient is `linear-gradient(135deg, var(--primary), var(--primary-2))`. The contrast table in Visual direction is the acceptance reference.

| Type token | Value | Usage |
|---|---|---|
| UI sans | Geist Sans, self-hosted | all UI text |
| Mono | Geist Mono, self-hosted | paths, code, SHA, chips |
| Body | 16 px / 1.6, `max-w-[65ch]` | explanation, never smaller |
| Step role | 18 px, 20 px from `lg:` | "Role in the project" |
| Tour `h1` | 20 px mono semibold | file path or "Overview of {repo}" |
| Code | 14 px / 1.5 (13 px inside the landing app-frame) | code pane |
| Landing headline | `clamp(2.5rem, 5.6vw + 0.4rem, 4.5rem)`, 650, `-0.035em` | hero |

### Components

See "Components" above. Props and states for the unchanged ones are in the v1 handoff table, preserved here by reference: `UrlForm`, `AnalysisProgress`, `RefusalAlert`, `StepExplanation`, `StepControls`, `LiveAnnouncer` are unchanged. New: `SiteNav` (no props), `NewAnalysisDialog` (no props; hosts `UrlForm`), `CopyLinkButton` (no props; copies `window.location.href`).

### States and interactions

Unchanged from v1 except:

| Element | State | Behaviour |
|---|---|---|
| Any focusable | focus-visible | 2 px `--ring` ring, 2 px `--background` offset, plus `0 0 18px 2px rgb(165 180 252 / 0.35)` |
| Primary button | hover / active | lighter gradient (`#c7d2fe` to `#ddd6fe`) with stronger glow / 1 px down |
| New analysis (tour, not-found, error) | click, `Ctrl K`, `⌘K` | opens `NewAnalysisDialog`, focus on the field; Esc, the scrim and "Close" close it and return focus to the button |
| New analysis (landing) | click, `Ctrl K`, `⌘K` | scroll to top, focus the hero field (`#repo-url`) |
| Dialog | analysing | `AnalysisProgress` inside the card; closing abandons the client wait; success closes and navigates |
| Dialog | refused / failed / offline | the same `RefusalAlert`, focus on its heading |
| Copy link | clicked | label "Link copied" plus check (`--success`) for 3 s, announced |
| Stepper item | current / visited / upcoming | gradient fill and glow plus `aria-current="step"` / `--success` check plus hidden "visited" / outline `--input` |
| Cards (Overview rows, "How it works" items) | hover | translate up 2 px, border to `rgb(165 180 252 / 0.5)` |

### Responsive behaviour

| Breakpoint | Changes |
|---|---|
| ≥ 1024 px | Hero split; two-column tour; numbered stepper; `Ctrl K` hint visible; keyboard hint under the controls |
| 640 to 1023 px | Hero single column; tour single column, sticky bottom controls, "All steps" sheet; nav shows full labels |
| 390 to 639 px | Nav icon-only buttons (labels visually hidden), repo chip truncated, sha in the meta line, dialog top-anchored; 44 px targets |
| 320 px / 400% zoom | No horizontal page scroll; only the code pane scrolls on both axes; hero glow and grid stay clipped by `overflow: hidden` on the hero |

### Edge cases

Unchanged from v1 (long file, wide lines, long paths, long model text, step count, unknown tour URL, slow analysis, offline, first route load), plus: **very long `owner/repo`** truncates in the nav chip with the full name in `title` and the accessible name; **no `backdrop-filter` support** falls back to the 72% opaque fill; **hero opened at a very short viewport** (below 700 px tall) lets the hero grow past one screen instead of clipping; **dialog taller than the viewport** scrolls inside.

### Animation and motion

| Element | Trigger | Animation | Duration | Easing |
|---|---|---|---|---|
| Hero children | load | `translateY(14px)` to 0, stagger 90 ms, no opacity change | 600 ms, once | `cubic-bezier(0.2, 0.7, 0.2, 1)` |
| Hero glow | load | scale 1 to 1.12, 2 iterations alternate | 2.5 s each (5 s total) | ease-in-out |
| App-frame border sweep | load | conic gradient angle 0 to 360° via `@property --ang`, once | 4 s | `cubic-bezier(0.4, 0, 0.2, 1)` |
| Cards | hover | translate up 2 px, border colour | 150 ms | ease-out |
| Buttons | hover / press | background step / 1 px down | 150 ms | ease-out |
| Explanation column | step change | opacity 0 to 1 | 150 ms | ease-out |
| Stage indicator | in progress | spinner rotation | 1 s loop (while working) | linear |

Under `prefers-reduced-motion: reduce`: `*, *::before, *::after { animation: none !important; transition: none !important }`; the spinner becomes a static "in progress" glyph; glows and the border are shown in their final state. No ambient animation exceeds 5 s (WCAG 2.2.2).

### Accessibility notes

- Focus order: skip link, nav (mark, repo chip, commit chip, Copy link, New analysis), stepper or "All steps", step content, controls.
- Landmarks: `banner` containing `nav aria-label="Site"`, `nav aria-label="Tour steps"`, `main`, `contentinfo`; one `h1` per page.
- Announcements: one polite status region for stages, "Tour ready", step changes and "Link copied"; `role="alert"` only on refusal and failure containers, once.
- Checks to automate in Playwright: axe on landing (idle, refusal, progress, nav dialog open), tour (overview, step, last step) and the not-found page, **dark only**, at 390 and 1440 px; keyboard-only run of Flow A, B and E (`Ctrl K`, type, submit, Esc); contrast of the Shiki tokens on a fixture file (minimum 4.5:1 on `#0A0C12`); a computed check that the hero text colours stay on `--foreground`, `--muted-hero` or `--primary` and not on `--muted-foreground` over the glow.
- Manual check before go-live: VoiceOver on Safari, one pass through Flow A, B and E.
