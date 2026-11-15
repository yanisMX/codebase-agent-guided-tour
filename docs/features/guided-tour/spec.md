# Spec: Guided tour

Status: approved

## Problem Statement

As a junior developer who wants to contribute to an open-source project, I open the repository and get lost: I don't know where to start reading, I inspect component after component without seeing how they fit, it costs me time and energy, and most of the time I give up before contributing.

## Solution

I paste the URL of a public GitHub repository and get a **guided tour**: 5 to 10 **tour steps** ordered from the entry point to the core of the project. Each step shows one **source file**, its role in the architecture, why I should read it at this point, and the file's code beside the explanation. After the tour I know where the logic I care about lives, so I can find the file to change for a good first issue.

## User Stories

### Starting an analysis

1. As a Contributor, I want to paste a GitHub repository URL on the landing page, so that I can start a tour without creating an account.
2. As a Contributor, I want URLs in the common forms (`https://github.com/owner/repo`, with or without `.git`, trailing slash, or a `/tree/<branch>` suffix) to be accepted, so that I can paste whatever I copied.
3. As a Contributor, I want a clear error when the URL is not a GitHub repository URL, so that I know what to paste instead.
4. As a Contributor, I want a clear message when the repository is private or does not exist, so that I don't wait for nothing.
5. As a Contributor, I want a clear message when the repository is not TypeScript/JavaScript, so that I understand it is not supported yet.
6. As a Contributor, I want a clear message when the repository has none of the `src/`, `app/` or `lib/` folders, so that I understand why it is refused.
7. As a Contributor, I want a clear message when the repository has more than 200 source files in those folders, so that I understand the PoC limit.
8. As a Contributor, I want to see the progress of the analysis (downloading, reading the structure, summarising files, composing the tour), so that I know it is working and roughly how long it takes.
9. As a Contributor, I want a recoverable error message with a retry action when the analysis fails, so that a transient failure doesn't dead-end me.
10. As a Contributor, I want a clear message when I have reached the daily analysis limit, including when I can try again, so that I am not confused by a refusal.

### Reading the tour

11. As a Contributor, I want an overview at the start of the tour (what the project does, its main parts, how many steps), so that I have a frame before diving in.
12. As a Contributor, I want 5 to 10 tour steps (3 to 10 for a repository with fewer than 5 source files) ordered from the entry point to the core, so that I build my mental model progressively.
13. As a Contributor, I want each tour step to name exactly one source file, so that I always know what I'm looking at.
14. As a Contributor, I want each tour step to explain the file's role in the architecture, so that I understand where it fits.
15. As a Contributor, I want each tour step to explain why it comes at this point of the tour, so that the order makes sense to me.
16. As a Contributor, I want to see the file's code beside the explanation, with syntax highlighting and line numbers, so that I don't have to switch to GitHub.
17. As a Contributor, I want each tour step to link to the file on GitHub at the analysed commit, so that I can explore further.
18. As a Contributor, I want to move to the next and previous step with buttons and with the keyboard, so that reading the tour is fluid.
19. As a Contributor, I want to see where I am in the tour (step N of M) and jump to any step, so that I can come back to a step.
20. As a Contributor, I want a shareable URL for a tour, so that I can reopen it later or send it to someone.
21. As a Contributor, I want to know which commit the tour was generated from, so that I know whether it is up to date.

### Trust and quality

22. As a Contributor, I want every file named in the tour to really exist in the repository, so that I can trust the tour.
23. As a Contributor, I want the explanations to stay factual about the code, so that I am not misled by invented behaviour.
24. As a Contributor, I want a tour of a repository and commit already analysed to load instantly, so that I don't wait twice.

### Interface quality

25. As a Contributor, I want a landing page that explains in a few seconds what the product does and for whom, so that I know it is for me.
26. As a Contributor, I want both screens to work well on desktop and on mobile, so that I can read a tour anywhere.
27. As a Contributor, I want a polished dark interface, so that reading code is comfortable. (Owner decision 2026-11-15: dark only, expressive showcase style; replaces "follows my system preference".)
28a. As a Contributor, I want a navigation bar on every screen to go back home and start a new analysis, so that I never have to use the browser's Back button. (Owner decision 2026-11-15.)
28. As a Contributor using a keyboard or a screen reader, I want every action reachable and announced, so that the product is usable for me.

### Owner (operations)

29. As the owner, I want each uncached analysis to cost at most $0.30, so that the free service stays affordable.
30. As the owner, I want analyses estimated above the budget to be refused before any model call, so that I never pay for an oversized analysis.
31. As the owner, I want a daily analysis limit per IP address, so that one visitor cannot drain the budget.
32. As the owner, I want the Anthropic key and any GitHub token to stay server-side, so that they cannot leak.
33. As the owner, I want each analysis to record its token usage and cost, so that I can verify the budget holds.
34. As the owner, I want an evaluation I can run on a fixed set of known repositories, so that I can measure tour quality when I change the pipeline.

## Acceptance Criteria

1. Pasting a valid public TS/JS repository URL that meets the limits produces a guided tour of 5 to 10 tour steps, or of min(5, source file count) to 10 steps when the repository has fewer than 5 source files; a repository with fewer than 3 source files is refused with a distinct message and no model is called. (Stories 1, 12; user decision 2026-11-15)
2. The URL forms of story 2 are accepted; any URL whose host is not `github.com`, or that has no owner/repo, is refused before any network call. (2, 3)
3. Private or missing repositories, non-TS/JS repositories, repositories without `src/`, `app/` or `lib/`, and repositories above 200 source files in those folders are each refused with a distinct, human-readable message, and no model is called. (4, 5, 6, 7)
4. Only source files under `src/`, `app/` and `lib/` are counted and analysed; dependencies, lockfiles, build output, generated files and test files (`*.test.*`, `*.spec.*`, `__tests__/`) are excluded. (6, 7)
5. The repository is fetched as a single archive per uncached analysis. (Implementation Decisions)
6. Every tour step names a source file present in the analysed archive; a tour containing any other file is never shown. (13, 22)
7. Each tour step shows: file path, role, reason for its position, the file's code with highlighting and line numbers, and a GitHub link pinned to the analysed commit. (14, 15, 16, 17)
8. The tour starts with an overview and shows "step N of M"; steps are navigable by buttons, by the keyboard arrow keys, and by direct selection. (11, 18, 19)
9. Each tour has a stable URL that reopens it; the analysed commit is displayed. (20, 21)
10. A second request for the same repository and commit returns the cached tour without any model call. (24)
11. The analysis shows its progress stages; a failure shows a message and a retry action. (8, 9)
12. A visitor above the daily per-IP limit is refused with a message stating when they can retry, and no model is called. (10, 31)
13. Before calling any model, the token count of the planned requests is estimated; if the estimated cost exceeds $0.30 the analysis is refused. Measured cost of each analysis is recorded and stays ≤ $0.30. (29, 30, 33)
14. No secret appears in client bundles, responses, or logs. (32)
15. Both screens are responsive (390 px to 1440 px), use a single dark theme whatever the system preference, meet WCAG 2.2 AA contrast, and are fully keyboard-operable. (25, 26, 27, 28)
16. An evaluation command runs the pipeline on a fixed set of reference repositories and reports, per repository: file validity rate, a quality score against a reference tour, and cost. (34)
17. The application is deployed at a public URL. (PoC brief)

## Implementation Decisions

- **Analysis core**: one deep module that takes a repository reference and returns either a guided tour or a typed refusal. Everything about fetching, filtering, static analysis, model calls, validation and cost control lives behind it. The web layer only calls it and renders the result.
- **Three-stage pipeline** inside the analysis core:
  1. Static analysis, no AI: file tree of `src/`, `app/`, `lib/`; import graph; `package.json` (name, description, `main`, `exports`, `bin`, scripts); candidate entry points.
  2. Per-file summaries with **Claude Haiku 5.5**, batched within its lower-price prompt size.
  3. Tour composition with **Claude Sonnet 5.5** from the static analysis and the summaries, returning structured output (overview plus ordered tour steps).
- **Validation**: every tour step's file path is checked against the archive listing; an invalid tour is regenerated once, then refused.
- **Repository access**: adapters at the system boundaries: GitHub (metadata + single archive download) and the Claude API. Both are injected into the analysis core so they can be faked in tests.
- **Untrusted content**: repository content and model output are both untrusted (prompt injection, XSS). Detailed controls belong to the threat model in `architecture.md`.
- **Cost control**: token-count pre-check against the $0.30 budget (raised from $0.20 by the owner on 2026-11-15: the conservative pre-check refused a 189-file repository that really costs $0.11), capped output tokens per call, cache keyed by repository and commit, per-IP daily limit, monthly hard cap set in the Anthropic console.
- **Interface**: two screens, landing and tour; shadcn/ui; English; light and dark mode. Landing designed with the `design-taste-frontend` skill, tour page with `ui-design`.
- **No accounts, no personal data**: only public repository content and generated tours are stored, in the cache.
- **Stack, hosting, cache store, limits on duration**: chosen by the architect; the hosting time limit must accommodate an analysis (spike).

- **Limits approved in phase 1** (defaults from the `security-threat-model` skill; the architect confirms exact values in the threat model's Limits table):
  - 10 analyses per IP per day, keyed on a salted hash of the platform-provided client IP, on a shared store.
  - A global daily cap of analyses derived from the monthly budget (10 €/month at ≤ $0.30 per analysis gives roughly 35 to 100 analyses per month).
  - Cache hits do not count against either limit.
  - An analysis estimated above $0.30 is refused, never trimmed.
  - No bot challenge in the PoC; listed as an accepted risk.

## Testing Decisions

- Good tests check external behaviour through the seams only, never implementation details; expected values come from known fixtures, never recomputed the way the code does.
- **Seam 1, the analysis core interface** (the main seam): given a repository reference, assert the tour or the refusal. GitHub and Claude adapters are replaced by fakes at the boundary, fed by small fixture archives (valid repo, no `src/`/`app/`/`lib/`, too many files, path traversal entry, a model response citing a non-existent file). Covers acceptance criteria 1 to 6, 10, 12, 13.
- **Seam 2, the browser** (end to end with Playwright, real app, faked analysis core responses or a recorded one): landing flow, progress, errors, tour navigation, keyboard, responsive and dark mode, accessibility checks. Covers 7, 8, 9, 11, 15.
- **Evaluation** (not a unit test, costs real money, run on demand): reference repositories with expected key files and a reference tour; reports file validity, quality score and cost. Covers 13 and 16.
- Prior art: none, greenfield repository.

## Out of Scope

User accounts and login, private repositories, languages other than TypeScript/JavaScript, folders other than `src/`, `app/` and `lib/`, interactive dependency graph, Q&A chat about the code, French interface.

## Further Notes

- Success of the PoC is measured by the product owner on 3 unfamiliar repositories (see `poc-brief.md`).
- The 2-day deadline is the dominant constraint: anything not listed here is deferred.
