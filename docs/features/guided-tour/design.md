# Design: Guided tour

Status: approved

Inputs: `poc-brief.md`, `spec.md` (approved), `GLOSSARY.md`. `architecture.md` did not exist when this was written; the places where the design depends on it are flagged in Open questions. The repo has no UI code yet (greenfield), so the "existing system" is shadcn/ui defaults on Tailwind, adopted as is.

Scope split from the spec: the **landing** is built by an implementer using the `design-taste-frontend` skill (composition, hero, motion, its browser finish gate). This document fixes its content, states, copy, tokens and accessibility constraints, and leaves the visual composition to that skill. The **tour page** is fully specified here.

## Principles

1. **Reading beats chrome.** The tour page exists to let a Contributor read an explanation and its code together. Everything else (header, navigation, metadata) stays small and quiet.
2. **One step, one file, one screenful of attention.** A tour step shows exactly one source file; the path is the heading. Never show two steps at once.
3. **Refusals are answers, not errors.** Each refusal says what is wrong with this repository and what to try instead, in the place where the Contributor can act on it immediately (the URL field, value preserved).
4. **Honest progress.** Four named stages, no fake percentage, no invented time promises. The Contributor knows it is working and which stage it is in.
5. **Untrusted text is only ever text.** Explanations come from a model and code comes from a stranger's repo. Both render as plain text or tokenised spans, never as raw HTML.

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

`/tour/<owner>/<repo>/<unknown-sha>` shows a not-found state with one action: "Analyse a repository" to the landing.

### Flow D: keyboard and screen reader (story 28)

Covered in Accessibility. Summary: the whole of Flow A and B is operable with Tab, Enter, Space and the left/right arrows, and each state change is announced.

## Screens

### Screen 1: Landing (`/`)

**Purpose:** tell a Contributor in a few seconds what this is and for whom, and get a URL into the field. **Stories:** 1 to 10, 24, 25, 27, 28.

**Hierarchy:** (1) the headline promise, (2) the URL field with its action, (3) proof of what comes out (a real, static rendering of a tour step, built from the real `StepExplanation` and `CodePane` components, not a stock photo or mock illustration), (4) the limits, stated plainly (public, TS/JS, up to 200 source files in `src/`, `app/`, `lib/`).

**Primary action:** "Show me the tour" (submit).

**Content** (the `design-taste-frontend` skill decides composition; plain, specific copy, no filler):

- Headline: "Know where to start reading any TypeScript repo."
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
| Light / dark | Follows `prefers-color-scheme`; both designed, see Visual direction. |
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

### Screen 2: Tour page (`/tour/<owner>/<repo>/<sha>`)

**Purpose:** read the tour step by step with the code beside the explanation. **Stories:** 11 to 24, 26 to 28.

**Page regions, in DOM and tab order**

1. Skip link: "Skip to tour content".
2. Header (landmark `banner`): product name (link to `/`), then `{owner}/{repo}` (plain text, link to the repo on GitHub), `CommitBadge` (short SHA linking to the commit; full SHA in the accessible name), "Copy link" button.
3. Step navigation (`nav`, "Tour steps"): the stepper and the "All steps" button.
4. Main (`main`): the step view (`StepExplanation` + `CodePane`).
5. Step controls: Previous / Next (bottom of explanation on desktop, sticky bottom bar on mobile).

**Hierarchy on a tour step (desktop):** (1) the file path as the `h1`/`h2` heading, (2) "Step N of M" and the role sentence, (3) code on the right, (4) the "Why now" paragraph, (5) GitHub link and controls.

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
| Error: tour not found | Page: "We couldn't find that tour" / "The link may be wrong, or the tour may have been removed." Button "Analyse a repository". |
| Error: unexpected render failure | Error boundary: "Something went wrong showing this tour" / "Reload the page. If it keeps happening, analyse the repository again." Buttons "Reload", "Go to the landing page". |
| Offline / slow | Tour is static once loaded, so reading works offline. Only "Copy link" and navigation to GitHub need nothing special. If the first load hangs, the browser's own error page applies; no custom handling. |
| Link copied | Button label changes to "Link copied" for 3 s (icon plus text) and a polite live region announces it. |
| Empty / partial / permission denied / destructive | Not applicable. A tour with fewer than 5 or more than 10 steps is never shown (validated upstream); the UI renders whatever count it receives (1 to 10) without special states. |
| Light / dark | Follows system preference; code theme switches with it. |
| Reduced motion | Step change has no slide animation by default; with no preference, a 150 ms fade of the explanation only. |

**Copy: tour page**

- Overview heading: "Overview of {repo}". Meta line: "{M} steps · analysed at commit {sha7}". Start button: "Start the tour". Steps list heading: "Steps in this tour".
- Step meta: "Step {n} of {M}". Sections within a step (each an `h3`): "Role in the project", "Why read it now". Link: "View {path} on GitHub" (opens in a new tab; text adds "(opens in a new tab)" visually hidden).
- Buttons: "Previous", "Next", "Start the tour", "Back to overview" (only appears as Previous on step 1: label "Overview"), "All steps", "Copy link", "Analyse another repository".
- Commit badge accessible name: "Analysed at commit {full sha}. Opens the commit on GitHub." Tooltip is not used; the full SHA is the link title only for pointer users and the accessible name carries it for the rest.
- Keyboard hint (small, under the controls on desktop only, hidden on touch): "Tip: use the left and right arrow keys to move between steps."

## Components

Reuse (shadcn/ui, unmodified unless noted): `Button`, `Input`, `Label`, `Alert` (refusals and failure), `Badge`, `Separator`, `Skeleton`, `Sheet` (mobile "All steps"; uses Radix `Dialog`, so it traps focus and returns it to the trigger). Not used: `Tooltip` (hover-only info is an accessibility risk), `Progress` with a percentage (no honest percentage), `Toaster` (a visually-hidden live region plus inline text is enough; one less dependency), `ScrollArea` (custom scrollbars hurt keyboard scrolling; use native overflow with `tabindex="0"`).

New (each justified: shadcn has no equivalent):

| Component | Why new | Props in plain language | States |
|---|---|---|---|
| `UrlForm` | Field plus submit with the analysis lifecycle | initial value; status (`idle`, `checking`, `analysing`, `refused`, `failed`); the refusal or failure to show; callbacks | all landing states above |
| `AnalysisProgress` | A 4-stage ordered list is not shadcn's `Progress` | repo name; current stage (1 to 4); optional "files done / total"; slow flag; on cancel | per stage: pending, in progress, done; slow notice |
| `RefusalAlert` | Wraps `Alert` with a typed refusal (kind -> heading, body, actions) so copy lives in one table | refusal kind plus its data (file count, retry time) | one per refusal kind; failure variant has Retry |
| `TourShell` | The two-column / one-column layout and sticky behaviour | step content; layout slots | desktop, below-1024 |
| `StepNav` | Numbered stepper (desktop) plus "All steps" sheet | list of steps (path, role); current index; on select | current, visited, upcoming (visited has a check icon plus hidden text "visited"), focus, overview item |
| `StepExplanation` | The reading column | step (path, role, why, GitHub URL); index; total | overview variant, step variant |
| `CodePane` | Highlighted code with line numbers and horizontal scroll | file path; highlighted tokens (never raw HTML); total lines; truncated flag; GitHub URL | ideal, truncated, loading skeleton |
| `StepControls` | Previous / Next, last-step variant | index; total; callbacks | first, middle, last; sticky bar variant on mobile |
| `CommitBadge` | Short SHA that links to the commit | repo; full SHA | default |
| `LiveAnnouncer` | One visually-hidden `role="status"` region for step changes, copy confirmation and progress stage changes | message | n/a |

Behaviour details that are easy to get wrong:

- `CodePane` renders each line as a `<span class="line">` with the line number from a CSS counter (`::before`, `user-select: none`), so copying code does not copy numbers. Tokens are `<span>`s with a class or a CSS variable colour; the text is inserted as text nodes. Any HTML-looking content in the repository is escaped.
- The code region is `role="region"`, `aria-label="Code of {path}"`, `tabindex="0"`, so keyboard users can scroll it.
- `StepExplanation` renders model text as plain paragraphs. If the architect decides on limited markdown (inline code only), only a fixed allow-list (`code`) is rendered, never links or HTML from the model.

## Visual direction

Reuse shadcn/ui's token model (CSS variables `--background`, `--foreground`, `--muted`, `--muted-foreground`, `--border`, `--ring`, `--primary`, `--destructive`) with the `neutral` base, Tailwind defaults for spacing (4 px grid) and `rounded-lg` radius (0.5rem). Only the values below are customised; each is chosen for contrast. Ratios are computed targets against the stated background; the implementer verifies them with an automated check (axe in Playwright, spec seam 2).

| Token | Light | Dark | Role and contrast |
|---|---|---|---|
| `--background` | `#FFFFFF` | `#0A0A0A` | page |
| `--foreground` | `#0A0A0A` | `#FAFAFA` | body text, about 19:1 |
| `--muted-foreground` | `#525252` | `#A3A3A3` | secondary text, about 7.8:1 light, 8:1 dark |
| `--primary` | `#4338CA` | `#A5B4FC` | links, primary button fill; white text on light primary about 8:1, `#0A0A0A` text on dark primary about 9:1 |
| `--border` (decorative) | `#E5E5E5` | `#262626` | separators only; never the sole indicator |
| `--input` (field border) | `#737373` | `#8A8A8A` | UI component boundary, at least 3:1 (4.7:1 light, 5.4:1 dark) |
| `--ring` (focus) | `#4338CA` | `#A5B4FC` | 2 px ring plus 2 px offset, at least 3:1 against both adjacent colours |
| `--destructive` | `#B91C1C` | `#FCA5A5` | error text and icon, about 6.5:1 light, 10:1 dark; always paired with an icon and words |
| `--code-bg` | `#F6F8FA` | `#0D1117` | code pane background |

- **Type:** Geist Sans (or the system sans stack if the architect avoids web fonts) for UI, Geist Mono / `ui-monospace` for paths and code. Scale: 14 px code, 16 px body (never below 16 px for explanations), 18/20 px step role, `h1` file path 20 px mono semibold on the tour page, landing headline 40 to 56 px fluid (set by `design-taste-frontend`). Body line-height 1.6, code 1.5. Explanation measure capped at 65 ch.
- **Code highlighting:** Shiki with dual themes `github-light` and `github-dark` switched by CSS variables (`prefers-color-scheme`), server-side so no highlighter ships to the client. Rule: token colours must hit 4.5:1 on `--code-bg`; if a default token fails, use `github-light-high-contrast` / `github-dark-high-contrast`. Verified by the automated contrast check on a fixture file.
- **Density and shape:** generous whitespace around the explanation; the code pane is a bordered rounded block with a header row (path, language, line count). One accent colour (`--primary`); no gradients on the tour page. The landing may be bolder (the `design-taste-frontend` skill's call) but must stay on these tokens and contrast rules.
- **Dark mode:** follows `prefers-color-scheme` only (story 27). No manual toggle in the PoC (Open question 6). Set `color-scheme: light dark` so native scrollbars and form controls match.
- **Icons:** `lucide-react` (ships with shadcn). Every icon-only control has an accessible name; decorative icons are `aria-hidden`.
- **Motion:** only the 150 ms explanation fade and spinner/stage indicator; all disabled under `prefers-reduced-motion: reduce` (the spinner is replaced by a static "in progress" glyph).

## Accessibility

Target: WCAG 2.2 AA. The `design:accessibility-review` skill (which audits against 2.1 AA) was run mentally against the screens and each finding is folded in below; the 2.2 criteria it does not cover (2.4.11, 2.5.8, 3.3.7) are added explicitly. No prototype variants exist to audit.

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
- **Contrast and colour (1.4.3, 1.4.11, 1.4.1):** tokens above. State is never colour alone: visited steps get a check icon, errors get an icon and text, the current step has a filled shape plus `aria-current`, links are underlined within text.
- **Target size (2.5.8, mobile 44 px):** all buttons and stepper items at least 44 x 44 on touch layouts, at least 32 x 32 on desktop (above the 24 x 24 minimum). Spacing between stepper items 8 px.
- **Reflow and zoom (1.4.10, 1.4.4, 1.4.12):** single column below 1024 px so 320 CSS px and 400% zoom work; only the code pane scrolls in two dimensions (permitted for code). All sizes in `rem`; no clipped text with user text-spacing overrides.
- **Focus not obscured (2.4.11):** the sticky bottom bar and sticky header get `scroll-padding` equal to their height so focused elements are never hidden under them.
- **Redundant entry (3.3.7):** the typed URL is preserved after every refusal, failure and cancel.
- **Errors (3.3.1, 3.3.3):** each says what is wrong and what to do (copy table), tied to the field with `aria-describedby`.
- **Preferences:** `prefers-color-scheme` and `prefers-reduced-motion` respected; no autoplay, no time limits (analysis waiting is not a user time limit, and Cancel is always available).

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

### Remaining risks (accepted or for the implementer to verify)

- **Model text quality is outside design control:** very long role or "why" paragraphs hurt reading; the architect should cap lengths in the output schema (suggest role <= 280 chars, why <= 400). Layout tolerates more, scrolling the left column.
- **Code on mobile at 14 px with horizontal scroll** is a usability compromise, not a WCAG failure; mitigated by the GitHub link.
- **Screen-reader reading of code** is inherently poor; no fix beyond a clear name and the GitHub link.
- **Manual testing is still needed** with VoiceOver (Safari) and NVDA (Firefox); the skill's audit is design-level, and Playwright plus axe covers only about a third of issues.
- **Landing visual choices** made later by `design-taste-frontend` (motion, hero imagery, any shader) must be re-audited against this section; any decorative animation needs a reduced-motion fallback.

## Prototype

No variants built. Reason: the spec already fixes the desktop layout ("code beside the explanation") and the mobile question has a standard answer; the cost of 3 prototypes exceeds the value under the 2-day deadline. Branch: none. If the user wants to explore the mobile arrangement, the three variants would be: (A) stacked with sticky Prev/Next bar (the design above), (B) two tabs "Explanation / Code", (C) bottom sheet with the code over the explanation. Each would run as a route with `?variant=`.

## Open questions

None. Resolved with the user on 2026-11-15:

1. Mobile tour step: stacked (explanation, then code) with a sticky Prev/Next bar. No prototypes.
2. Progress: streamed by the analysis route as NDJSON (4 stages, plus "n of N files" while summarising), shown in place on the landing; navigation to the tour only on success (architecture.md).
3. Step in the URL: `?step=N` with `replaceState`.
4. Long files: first 500 lines, with a "view full file on GitHub" notice.
5. "Try an example" points to one of the evaluation repositories, cached before go-live (ticket 12).
6. No manual theme toggle; system preference only.
7. Model text: `label` ≤ 60, `role` ≤ 280, `why` ≤ 400 characters, plain text plus inline code. Tour URL: `/tour/<owner>/<repo>/<sha>`.

## Handoff

Generated with `design:design-handoff` after approval (2026-11-15). This section restates the design above as build specs; where they differ, the sections above and `architecture.md` win. Stack: Next.js 16 App Router, shadcn/ui on Tailwind 4, `next-themes` following the system, Shiki on the server, `lucide-react`.

### Layout

| Region | Desktop (≥ 1024 px, `lg:`) | Below 1024 px |
|---|---|---|
| Landing | Single centred column, content max-width set by `design-taste-frontend`; form block max-width `max-w-xl` | Same, 16 px side gutter (`px-4`) |
| Tour header | Sticky top, height 56 px (`h-14`), `border-b border-border` | Same; repo name truncates with ellipsis, full name in `title` and accessible name |
| Stepper (`StepNav`) | Row of numbered buttons under the header, sticky below it, 32 × 32 targets, `gap-2` | Replaced by "Step N of M" text plus "All steps" button (opens `Sheet`, side `bottom`) |
| Step body (`TourShell`) | Two columns, `gap-8`: explanation `w-[40%] min-w-[360px] max-w-[520px]`; code pane fills the rest, `sticky` under header + stepper, `h-[calc(100dvh-var(--header-h)-var(--stepper-h)-16px)]`, own scroll | One column: heading and role, "Why read it now", code (`max-h-[70dvh]`, own scroll on both axes), GitHub link |
| Step controls | Bottom of the explanation column | Sticky bottom bar, height 64 px, `border-t`, 44 × 44 targets; `scroll-padding-bottom: 64px` on `html` |

Set `--header-h` and `--stepper-h` as CSS variables on the tour root and reuse them for `scroll-padding-top` (WCAG 2.4.11).

### Design tokens used

shadcn `neutral` base on Tailwind spacing (4 px grid) and `--radius: 0.5rem`. Custom values, as CSS variables in `globals.css` under `:root` and `@media (prefers-color-scheme: dark)`:

| Token | Light | Dark | Usage |
|---|---|---|---|
| `--background` | `#FFFFFF` | `#0A0A0A` | page |
| `--foreground` | `#0A0A0A` | `#FAFAFA` | body text |
| `--muted-foreground` | `#525252` | `#A3A3A3` | meta lines, helper text, step meta |
| `--primary` / `--primary-foreground` | `#4338CA` / `#FFFFFF` | `#A5B4FC` / `#0A0A0A` | primary buttons, links, current step |
| `--border` | `#E5E5E5` | `#262626` | decorative separators only |
| `--input` | `#737373` | `#8A8A8A` | URL field border (≥ 3:1) |
| `--ring` | `#4338CA` | `#A5B4FC` | focus: `ring-2 ring-offset-2` on every control |
| `--destructive` | `#B91C1C` | `#FCA5A5` | refusal and error icon and heading |
| `--code-bg` | `#F6F8FA` | `#0D1117` | code pane background |

| Type token | Value | Usage |
|---|---|---|
| UI sans | Geist Sans via `next/font` (self-hosted, CSP-safe) | all UI text |
| Mono | Geist Mono, fallback `ui-monospace` | paths, code, SHA |
| Body | 16 px / 1.6, measure `max-w-[65ch]` | explanation text, never smaller |
| Step role | 18 px (`text-lg`), 20 px from `lg:` | "Role in the project" paragraph |
| Tour `h1` | 20 px mono semibold | file path, or "Overview of {repo}" |
| Code | 14 px / 1.5 | code pane |
| Landing headline | fluid 40 to 56 px (`clamp`) | set by `design-taste-frontend` |

### Components

| Component | Variant | Props | Notes |
|---|---|---|---|
| `UrlForm` | — | `initialUrl?: string`; reads the NDJSON stream from `POST /api/analyses` | Owns status `idle \| checking \| analysing \| refused \| failed \| offline`; keeps the typed value through every state (3.3.7); client-side URL check on submit only |
| `AnalysisProgress` | default, slow | `repo: string`, `stage: 1 \| 2 \| 3 \| 4`, `files?: { done: number; total: number }`, `slow: boolean`, `onCancel()` | `<ol>` of 4 stages, each with icon + hidden state word; `slow` set by the client after 60 s in stage 3 or 4 |
| `RefusalAlert` | one per refusal `reason`, plus `failure` and `offline` | `refusal: Refusal` (typed union from the analysis core), `onRetry?`, `onEdit()` | Copy comes from the single table in Screen 1; heading gets `role="alert"` once on mount and receives focus |
| `TourShell` | `lg` two-column, below `lg` one column | `nav`, `explanation`, `code`, `controls` slots | Pure layout; no state |
| `StepNav` | stepper (lg), sheet (below lg) | `steps: { label: string; path: string }[]`, `current: number` (0 = Overview), `visited: Set<number>`, `onSelect(i)` | Buttons, `aria-current="step"` on current; accessible name "Step 3: {path}, visited"; uses `label` (≤ 60 chars) visibly |
| `StepExplanation` | overview, step, finish | overview: `summary`, `parts`, `total`; step: `path`, `role` (≤ 280), `why` (≤ 400), `githubUrl`, `index`, `total` | Model text as plain text; only inline code spans rendered, from a fixed allow-list |
| `CodePane` | ideal, truncated, skeleton | `path`, `lines: Token[][]` (from Shiki `codeToTokens`, server-side), `totalLines`, `truncated: boolean`, `githubUrl` | Text nodes only, never `dangerouslySetInnerHTML`; line numbers via CSS counter, `user-select: none`; `role="region" tabindex="0" aria-label="Code of {path}"` |
| `StepControls` | first, middle, last; inline (lg), sticky bar (below lg) | `index`, `total`, `onPrev()`, `onNext()`, `onFinish()` | On step 1 Previous reads "Overview"; on the last step Next becomes "Finish" |
| `CommitBadge` | — | `owner`, `repo`, `sha` | Shows `sha.slice(0, 7)` in mono; accessible name carries the full SHA |
| `LiveAnnouncer` | — | `message: string` | One visually hidden `role="status" aria-live="polite"` for the whole app |

Reused from shadcn without changes: `Button`, `Input`, `Label`, `Alert`, `Badge`, `Separator`, `Skeleton`, `Sheet`.

### States and interactions

| Element | State | Behaviour |
|---|---|---|
| Submit button | hover / active | shadcn default (`bg-primary/90`) |
| Submit button | checking | spinner (`aria-hidden`) and label "Checking...", field `readOnly`, form `aria-busy="true"` |
| URL field | invalid | `aria-invalid="true"`, `border-destructive`, icon + text below, linked with `aria-describedby`, focus returns to the field |
| Form area | analysing | replaced in place by `AnalysisProgress`; focus moves to its heading |
| Form area | refused / failed | `RefusalAlert` above the restored field; focus on the alert heading; Retry re-sends the same URL |
| Cached result | instant | "Opening your tour..." panel, then `router.push` to `/tour/<owner>/<repo>/<sha>` |
| Stepper item | current / visited / upcoming | filled `bg-primary` + `aria-current` / check icon + hidden "visited" / outline |
| Tour container | ArrowLeft / ArrowRight | previous / next step, ignored when the event target is inside the code region, an input or an open dialog |
| Step change | any | `history.replaceState` with `?step=N`, update `<title>`, focus the step heading (`tabindex="-1"`), scroll to top below `lg`, announce "Step N of M: {path}" |
| Copy link | clicked | `navigator.clipboard.writeText(location.href)`; label "Link copied" + check icon for 3 s; announced |
| GitHub links | — | `target="_blank" rel="noopener noreferrer"`, visually hidden "(opens in a new tab)" |

### Responsive behaviour

| Breakpoint | Changes |
|---|---|
| ≥ 1024 px | Two columns, sticky code pane, numbered stepper, keyboard hint visible |
| 768 to 1023 px | Single column, sticky bottom controls, "All steps" sheet, no keyboard hint |
| 390 to 767 px | As above; 44 × 44 targets; header shows only product mark, repo name (truncated) and Copy link icon button with accessible name |
| 320 px / 400 % zoom | Must reflow with no horizontal page scroll; only the code pane scrolls on both axes |

### Edge cases

- **Long file:** first 500 lines rendered, then a notice row "Showing the first 500 of {n} lines. View the full file on GitHub."
- **Wide lines:** no wrapping; horizontal scroll in the code pane; line-number gutter `sticky left-0` with `bg-[var(--code-bg)]`.
- **Long paths:** wrap at `/` with `break-words` in headings; never truncated (the path is the heading).
- **Long model text:** capped upstream (label 60, role 280, why 400); the explanation column scrolls with the page.
- **Step count:** render whatever 1 to 10 steps arrive; no special state.
- **Unknown tour URL:** not-found page with "Analyse a repository".
- **Slow analysis:** after 60 s in stage 3 or 4, extra line "This one is taking longer than usual...".
- **Offline:** a failed `fetch` shows the offline alert with Retry; a loaded tour keeps working offline.
- **First route load:** `loading.tsx` skeleton (header, explanation lines, code block) with `aria-busy`.

### Animation and motion

| Element | Trigger | Animation | Duration | Easing |
|---|---|---|---|---|
| Explanation column | step change | opacity 0 → 1 | 150 ms | `ease-out` |
| Stage indicator | stage in progress | spinner rotation | 1 s loop | linear |
| Copy link label | copied | none, text swap | — | — |

Under `prefers-reduced-motion: reduce`: no fade, and the spinner is replaced by a static "in progress" glyph. Landing motion chosen by `design-taste-frontend` must have the same fallback.

### Accessibility notes

- Focus order: skip link → header (home, repo, commit, Copy link) → stepper / "All steps" → step content → controls.
- Landmarks: `banner`, `nav aria-label="Tour steps"`, `main`, `contentinfo`; one `h1` per page.
- Announcements: one polite status region for stages, "Tour ready", step changes and "Link copied"; `role="alert"` only on refusal and failure alert containers (focus on their heading), once.
- Checks to automate in Playwright: axe on landing (idle, refusal, progress) and tour (overview, step, last step) in light and dark, at 390 and 1440 px; keyboard-only run of Flow A and B; contrast of Shiki tokens on a fixture file (switch to the high-contrast Shiki themes if any token fails).
- Manual check before go-live: VoiceOver on Safari, one pass through both flows.
