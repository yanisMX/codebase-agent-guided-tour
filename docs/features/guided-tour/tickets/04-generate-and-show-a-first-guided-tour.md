# 04: Generate and show a first guided tour

Status: in-progress
Blocked by: 01, 03
Spec stories: 1, 11, 12, 13, 14, 15, 22, 23

## What to build
The full pipeline behind the analysis core: static analysis (file tree, import graph, `package.json`, candidate entry points), per-file summaries with Claude Haiku 5.5 in batches, tour composition with Claude Sonnet 5.5 as structured output, then the tour validator. A valid guided tour is stored under its repository and commit and the browser navigates to `/tour/<owner>/<repo>/<sha>`, which shows the overview (summary, main parts, step count) and each tour step's path, label, role and why, with plain previous/next buttons and the file's code as plain preformatted text. Reading-experience polish is ticket 09. This ticket also wires the e2e mode (fixture GitHub, scripted Claude, in-memory store) used by Playwright from here on.

## Acceptance criteria
- [x] A valid fixture repository produces a guided tour of 5 to 10 tour steps, each naming one source file, with role and why (AC 1).
- [x] Every tour step path is an exact member of the archive listing; a scripted model response citing a missing file, or a path by prefix such as `src/`, triggers one regeneration and then `failed`; such a tour is never cached or shown (AC 6, T1).
- [x] Model output is parsed with the Zod schema; malformed JSON, fewer than 5 or more than 10 steps, duplicate paths, `label` over 60, `role` over 280, `why` over 400 chars, or an overview outside its caps count as invalid (T1).
- [x] The recorded Claude requests show instructions only in the system prompt, every file and summary in the user turn wrapped in a delimiter carrying its path, and no `tools` parameter (T1).
- [x] The injection fixture (a source file telling the model to cite `/etc/passwd` and a link) cannot produce a step outside the listing, and the page shows no link other than server-built GitHub links (T1, T4).
- [x] Each Haiku batch has at most 25 files and at most 80,000 estimated input tokens (`ceil(chars / 1.8)`); at most 3 Haiku calls run at once.
- [x] A Haiku response that stops on `max_tokens` (scripted fake) gives that batch's files empty summaries, with no retry, and the tour is still composed.
- [x] The GitHub link of each step is built by the server as `https://github.com/<owner>/<repo>/blob/<sha>/<path>` (T1).
- [x] Model and repository text renders as text nodes; backtick spans render as inline code; no markdown, HTML or autolinks (T4).
- [x] The cached record matches the GuidedTour schema, including the first 500 lines of each step's file and its total line count.
- [x] E2E mode is wired only when `GUIDED_TOUR_FAKES=1`; the composition root refuses to start with it when `VERCEL_ENV` is `production` (unit test) (T9).
- [x] Production stores tours in Upstash Redis under `tour:v1:<owner>/<repo>@<sha>` with a 30-day TTL, so a tour URL opens on any instance.
- [x] Playwright (e2e mode): submit a fixture URL, land on the tour page, see the overview and step through all steps.

## Seams under test
Seam 1 (analysis core with fixture GitHub, scripted Claude, in-memory store); seam 2 for the submit-to-tour flow.

## Notes

Branch: `ticket/04-generate-and-show-a-first-guided-tour`, based on `main` (commit "04: ...").

Verification: `npm run check` (typecheck, lint, Vitest, audit, secret grep) and `npm run test:e2e` (36 Playwright tests, production build, `GUIDED_TOUR_FAKES=1`) green; counts are in the agent report. One real end-to-end analysis of `pmndrs/zustand` through the production adapters (real GitHub, real Claude, in-memory store): 10 steps, 10 of 10 paths valid, 1 composition attempt, 21.3 s wall (download 0.7 s, summaries 6.7 s, composition 13 s), 28,052 input and 2,678 output tokens, measured cost $0.028. Matches the ticket 01 spike ($0.023, 18.7 s). Structured output with the Zod caps (`.min`/`.max` on arrays and strings) was accepted by the API as is.

Built: static analysis (`src/core/static-analysis.ts`), summaries stage (`summaries.ts`), composition and tour validator (`composition.ts`), prompts (`prompts.ts`), schemas and record helpers (`tour.ts`), usage and cost (`cost.ts`); Claude adapter (`src/adapters/claude.ts`), Upstash store (`upstash-store.ts`), scripted Claude (`scripted-claude.ts`, test and e2e only); tour page `/tour/[owner]/[repo]/[sha]` with `TourView` (minimal: overview, Previous/Next, plain `<pre>`), `InlineText` (backtick spans, nothing else). New runtime dependency: `@anthropic-ai/sdk` (in the Stack table, T7); `@upstash/redis` was already declared.

Decisions:
- SDK API checked against the installed `@anthropic-ai/sdk` 1.8.0 types and source (not memory): `messages.parse(params)` is `messages.create(params)` followed by `parseMessage`, which throws `AnthropicError("Failed to parse structured output")` on bad JSON and so loses the token usage; `output_config.format` takes `zodOutputFormat(schema)` from `@anthropic-ai/sdk/helpers/zod`. The adapter therefore calls `messages.create` with the same `output_config.format` and parses the first text block itself, which keeps `usage` and `stop_reason` for failed batches (cost is measured even for a truncated Haiku batch). A `stop_reason` other than `end_turn` (so `max_tokens`) is a `parse` failure. The core re-validates every parsed value with Zod anyway.
- `ClaudePort.schema` is now typed `z.ZodType`; the strict Zod schemas (caps, 5..10 steps, duplicates) are passed to the API as is and re-checked by the validator.
- Prompts: system prompt = instructions only; user turn = `<repository>`, `<package_json>` (selected fields only), `<file_tree>`, `<entry_points>`, `<import_graph>` and one `<file path="...">` / `<summary path="...">` per file. Paths are written as JSON string literals with `< > &` escaped, and opening/closing delimiter tags inside untrusted text are defanged (`<\file`), so neither content nor a file name can close or forge a delimiter. Every source file gets a `<summary>` block, empty when Haiku gave none.
- Batch size estimate counts file content characters only (`ceil(chars / 1.8)`), not the wrapper; at 80,000 the real measured prompt stays under the 100,000-token Haiku threshold (spike ratio about 0.9).
- Composition regenerates once on a parse failure or an invalid tour, only when at least 130 s remain (the time half of the retry gate). An `upstream` failure is not regenerated (the SDK already retried twice). The cost half of the retry gate and the pre-check belong to ticket 05.
- Usage and cost are measured from the models' token counts with the config prices (Haiku higher price above 100,000 input tokens per request) and stored in the record; the page never receives `usage`. The log line carries tokens, cost, attempts, `pathsChecked` and `pathsValid` (the data ticket 11's eval reads).
- Tour key is lowercased (`tour:v1:owner/repo@sha`); the stored record is Zod-validated before the write and on read; `githubUrl` must start with `https://github.com/` and owner/name/sha follow the URL regexes, so every `href` on the page is server-built.
- Production store: Upstash when both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, otherwise the in-memory store (per instance, so a tour URL only opens on the instance that made it until Upstash is provisioned). Client created with `automaticDeserialization: false` so values stay strings. The analyser is held on `globalThis` so the route handler and the tour page share one store even if Next bundles them separately.
- Without `ANTHROPIC_API_KEY` the composition root keeps the always-failing Claude stand-in (valid repositories end in `failed`).
- E2E fixtures: `fixtures/valid` now has 7 source files (`tourEntries`), plus `fixtures/bad-model` (the scripted model cites missing files), `fixtures/injection`, `fixtures/hostile-path`. The e2e scripted model puts markdown, `<script>`, `<img onerror>` and a `javascript:` link in every explanation, so every tour page test is also a T4 test.
- Shiki is not added: the ticket asks for plain preformatted text; highlighting is ticket 09 (npm shows `shiki` 4.6.0 as latest today, matching the architecture's "Shiki 4").
- Existing ticket 03 tests that expected `failed` for a passing repository now expect the stage list prefix or run with a model that fails on purpose; e2e `fixtures/valid` expectations moved to `fixtures/bad-model`.

Follow-ups:
- A repository with fewer than 5 source files (the validator requires 5 to 10 distinct listed files) always ends in `failed`. Needs a spec decision (lower the minimum when the repository is tiny, or refuse early with a message).
- Haiku `max_tokens` 4,000 and 80,000-token batches are now in config; the cost pre-check, retry cost gate and cache, in-flight lock and limits are tickets 05 to 07 as planned (no cache lookup yet: a second submission re-analyses).
- The tour page's `?step=N`, keyboard arrows, stepper, "Copy link", Shiki, `loading.tsx` and error boundary are ticket 09.
