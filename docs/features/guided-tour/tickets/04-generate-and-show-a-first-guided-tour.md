# 04: Generate and show a first guided tour

Status: ready
Blocked by: 01, 03
Spec stories: 1, 11, 12, 13, 14, 15, 22, 23

## What to build
The full pipeline behind the analysis core: static analysis (file tree, import graph, `package.json`, candidate entry points), per-file summaries with Claude Haiku 5.5 in batches, tour composition with Claude Sonnet 5.5 as structured output, then the tour validator. A valid guided tour is stored under its repository and commit and the browser navigates to `/tour/<owner>/<repo>/<sha>`, which shows the overview (summary, main parts, step count) and each tour step's path, label, role and why, with plain previous/next buttons and the file's code as plain preformatted text. Reading-experience polish is ticket 09. This ticket also wires the e2e mode (fixture GitHub, scripted Claude, in-memory store) used by Playwright from here on.

## Acceptance criteria
- [ ] A valid fixture repository produces a guided tour of 5 to 10 tour steps, each naming one source file, with role and why (AC 1).
- [ ] Every tour step path is an exact member of the archive listing; a scripted model response citing a missing file, or a path by prefix such as `src/`, triggers one regeneration and then `failed`; such a tour is never cached or shown (AC 6, T1).
- [ ] Model output is parsed with the Zod schema; malformed JSON, fewer than 5 or more than 10 steps, duplicate paths, `label` over 60, `role` over 280, `why` over 400 chars, or an overview outside its caps count as invalid (T1).
- [ ] The recorded Claude requests show instructions only in the system prompt, every file and summary in the user turn wrapped in a delimiter carrying its path, and no `tools` parameter (T1).
- [ ] The injection fixture (a source file telling the model to cite `/etc/passwd` and a link) cannot produce a step outside the listing, and the page shows no link other than server-built GitHub links (T1, T4).
- [ ] Each Haiku batch has at most 25 files and at most 80,000 estimated input tokens (`ceil(chars / 1.8)`); at most 3 Haiku calls run at once.
- [ ] A Haiku response that stops on `max_tokens` (scripted fake) gives that batch's files empty summaries, with no retry, and the tour is still composed.
- [ ] The GitHub link of each step is built by the server as `https://github.com/<owner>/<repo>/blob/<sha>/<path>` (T1).
- [ ] Model and repository text renders as text nodes; backtick spans render as inline code; no markdown, HTML or autolinks (T4).
- [ ] The cached record matches the GuidedTour schema, including the first 500 lines of each step's file and its total line count.
- [ ] E2E mode is wired only when `GUIDED_TOUR_FAKES=1`; the composition root refuses to start with it when `VERCEL_ENV` is `production` (unit test) (T9).
- [ ] Production stores tours in Upstash Redis under `tour:v1:<owner>/<repo>@<sha>` with a 30-day TTL, so a tour URL opens on any instance.
- [ ] Playwright (e2e mode): submit a fixture URL, land on the tour page, see the overview and step through all steps.

## Seams under test
Seam 1 (analysis core with fixture GitHub, scripted Claude, in-memory store); seam 2 for the submit-to-tour flow.

## Notes
