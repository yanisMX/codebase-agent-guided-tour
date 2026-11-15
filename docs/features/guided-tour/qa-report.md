# QA report: Guided tour

Status: pass

Verified on 2026-11-15, local checkout of main 87638f4 and production https://agent-baseline.vercel.app (deployed from the same commit). Result: 17 of 17 acceptance criteria pass; 4 of them (5, 12, 13 refusal branch, 16) are proven partly or only by automated tests because exercising them live would spend money or consume daily slots (listed under "Not verified live"). No blocking defect; 2 minor, non-blocking findings.

## Automated checks

| Command | Result |
|---|---|
| `npm ci` | ok (only fsevents install-script notice) |
| `npm run check` (typecheck, lint, test, check:audit, check:secrets) | green: vitest 21 files, 221 tests passed; `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities; secret grep clean (tracked files, history of all branches, `.next/static`) |
| `npm run typecheck` | exit 0 |
| `npm run lint` | clean |
| `npm run build` | ok (Next production build) |
| `E2E_PORT=3130 npm run test:e2e` | 114 passed (27.7 s) |

## Acceptance criteria

Production scenarios used `POST /api/analyses` (NDJSON stream) with curl, and Playwright (chromium, repo's `@playwright/test` and `@axe-core/playwright`, scripts kept outside the repo).

| AC | Scenario and observed | Verdict |
|---|---|---|
| 1 | Live uncached analysis of `https://github.com/immerjs/immer` (16 source files): stream `downloading`, `reading_structure`, `summarising 0/16 -> 16/16`, `composing`, then `{"type":"tour","href":"/tour/immerjs/immer/784c86bb...","cached":false}` in 20.7 s. Tour has 9 steps (5 to 10). Cached tours: zustand 9 steps, msw 9, hono 10. Too-small: `developit/mitt` -> `{"reason":"too_few_files","count":1}`, `alexreardon/tiny-invariant` -> count 2; no model called (no stage after `downloading`, no cost log). The 3-step minimum under 5 files is covered by unit tests (no real repo with 3 or 4 files was used live). | pass |
| 2 | Accepted live and resolved to the same cached tour: `https://www.github.com/pmndrs/zustand/`, `https://github.com/pmndrs/zustand.git`; `/tree/main` suffix accepted (`developit/mitt/tree/main` reached the archive stage). Refused with `{"reason":"invalid_url"}` and no stage event (no network call): `https://gitlab.com/a/b`, `https://github.com/onlyowner`, `not a url`, `https://github.com.evil.com/pmndrs/zustand`. | pass |
| 3 | `nonexistent-owner/repo` -> `not_found`; `psf/requests` -> `not_typescript`; `octocat/Hello-World` and `sindresorhus/is` -> `no_source_roots`; `prettier/prettier` -> `too_many_files` count 547; `eslint/eslint` and `vercel/next.js` -> `too_large` (rejected on GitHub-reported size before download). In the UI at 390 px each shows a distinct heading and body (e.g. "We can't see that repository", "This isn't a TypeScript or JavaScript project", "We couldn't find the code", "This repository is too large for now", "This repository is too small for a tour"), field value kept. No model call in any case (no summarising stage, no cost log). | pass |
| 4 | Filter proven by seam-1 unit tests (221 pass) and by live counts: immer 16 files / 95,475 bytes, mitt 1, tiny-invariant 2 (its `.flow.js` and `.ts` only) agree with my independent count from the GitHub tree API with test/`.d.ts`/dist excluded (immer 16, mitt 1, tiny-invariant 2). | pass |
| 5 | One archive per analysis: unit tests pass; the production log of the immer run shows a single analysis with one download stage. Request count to GitHub not directly observable from outside. | pass (tests; see Not verified live) |
| 6 | For all 4 tours on production (zustand 9, msw 9, hono 10, immer 9 steps) every step path was checked against the GitHub git tree at the analysed SHA: all exist. Immer log line: `pathsChecked 9, pathsValid 9`, `compositionAttempts 1`. Seam-1 tests cover invented paths, prefix paths and traversal. | pass |
| 7 | zustand `?step=2`: path heading `src/vanilla.ts`, sections "Role in the project" and "Why read it now" with text, "100 lines" code pane with 816 Shiki token spans (inline CSS variables, plain `<pre><code>`, no raw HTML), line numbers (e2e), link `https://github.com/pmndrs/zustand/blob/9fed2eb2.../src/index.ts` for step 1 with `target=_blank` and visually-hidden "(opens in a new tab)". | pass |
| 8 | Overview first ("Overview of zustand", description, parts list, "Start the tour"); "Step 1 of 9" after start; ArrowRight -> `?step=2`, `?step=3`; ArrowLeft -> `?step=2`; Next/Previous buttons move 3 then 2; numbered stepper and "All steps" dialog present (390 px dialog covered by e2e). | pass |
| 9 | `/tour/pmndrs/zustand/9fed2eb...` reopens in a fresh browser context; `?step=3` lands on "Step 3 of 9"; `?step=99` falls back to Overview; commit badge `9fed2eb` with accessible name "9fed2eb, analysed at commit 9fed2eb2f3af672da9f7bf694b996df3831fc207. Opens the commit on GitHub." linking to `https://github.com/pmndrs/zustand/commit/9fed2eb2...`; header repo link to `https://github.com/pmndrs/zustand`. Unknown tours return HTTP 404 with "We couldn't find that tour" and "Analyse a repository" (valid SHA of a known repo and unknown owner/repo both tested). Page title follows the step. | pass |
| 10 | Production API for zustand, msw, hono (with `.git`, `www.`, trailing slash variants) returns `cached:true` instantly with no `downloading` stage; via UI, submitting `honojs/hono` navigated to `/tour/honojs/hono/f6fbaf02...`. Immer's own log shows the first (uncached) run only; cache-hit no-model-call also covered in seam-1 tests. | pass |
| 11 | Live stream carried all stages (`downloading`, `reading_structure`, `summarising` with filesDone/filesTotal, `composing`); the progress panel, retry on failure and offline state are covered by e2e (`progress.spec.ts`, 114 passed). Not forced live (cannot trigger an upstream failure without breaking production). | pass (stages live; failure and retry via e2e) |
| 12 | Daily per-IP limit proven by `e2e/limits.spec.ts` and seam-1 tests (retry-time message, no model call). Not exercised live: it needs 10 uncached analyses from one IP. | pass (tests only, see Not verified live) |
| 13 | Live immer run log: `estimatedCostUsd 0.0627`, measured `costUsd 0.0275` (Haiku 41,224 in / 1,398 out; Sonnet 4,343 in / 1,401 out), so pre-check ran before any call and measured cost is 9 % of the $0.30 budget. Cost is recorded in the structured log. Over-budget refusal (`too_expensive` path) covered by seam-1 tests; no live repository triggers it within the limits. | pass |
| 14 | Production home page and all its `/_next/static` JS chunks (617,751 bytes) contain none of `sk-ant`, `ghp_`, `github_pat_`, `ANTHROPIC_API_KEY`, `IP_HASH_SALT`, `KV_REST_API_TOKEN`; tour page HTML likewise; `/.env` returns 404. Vercel logs of the run show structured metrics only, no secret. `npm run check:secrets` clean. CSP, HSTS, nosniff, referrer-policy and `frame-ancestors 'none'` headers present. (I did not read `.env`.) | pass |
| 15 | At 390 and 1440 px, light and dark (4 combinations), axe (wcag2a, wcag2aa, wcag21aa, wcag22aa) on landing, zustand and immer overview, and zustand and immer `?step=2`: 0 violations in all 20 runs; no horizontal page scroll at 390 px on any page. Invalid URL sets `aria-invalid=true`. Keyboard walkthroughs, focus-not-hidden and token contrast (4.5:1) pass in e2e for the 4 combinations. | pass |
| 16 | `npm run eval` without `--confirm-spend` prints the 3 reference repositories (zustand, msw, hono), "Estimated total cost: about $0.23" and refuses to start. The spend-free reporting logic (validity, recall, order agreement, cost) is covered by unit tests; the full run was not performed per instructions. | pass (command and guard verified, run not executed) |
| 17 | https://agent-baseline.vercel.app returns 200 and serves the landing (h1 "Know where to start reading any TypeScript repo."), tours and API. | pass |

## PoC success signal

- File validity 100 %: measured. All 36 steps across the 4 tours exist in the repository at the analysed commit (checked against the GitHub tree), and the validator log reports `pathsChecked`/`pathsValid` per run (immer 9/9).
- Cost at most $0.30: measured from the structured log `costUsd` per analysis (immer $0.0275). The eval command reports it for the 3 reference repositories (approx. $0.23 total estimate).
- Deployed within 2 days: URL live.
- "2 of 3 unfamiliar repositories, file found in under 15 minutes": a human judgement by the product owner; it cannot be automated. How to measure: the owner opens a tour of 3 unfamiliar repositories, picks a good first issue, and times the search. Tour content on the three cached repositories reads coherent (entry point first, core after) but I did not judge teaching quality.

## Not verified live (reason)

1. AC12 daily per-IP limit: needs 10 uncached analyses (budget rule: at most 2). Covered by `e2e/limits.spec.ts` and seam-1 tests, both green.
2. AC13 over-budget refusal and AC1 minimum of 3 steps for 3 or 4 file repositories: no suitable real repository or spend allowed; unit tests only.
3. AC11 failure and retry state on production: cannot force an upstream failure; e2e only.
4. AC5 single archive: not observable from outside; unit tests and log only.
5. AC16 full evaluation run: costs real money, forbidden here.
6. Only 1 of the 2 allowed uncached analyses was used.

## Defects

None blocking. Minor, non-blocking:

1. Grammar: the too-small refusal reads "It has 1 source files in src/, app/ and lib/." for a count of 1. Reproduce: submit `https://github.com/developit/mitt` on the landing page. Suggested fix: pluralise (also "2 source files" is fine).
2. The `too_large` refusal (e.g. `eslint/eslint`, `vercel/next.js`) is distinct from `too_many_files` but its message ("Its download or its source files are bigger than we can read within our limits") gives no file count, unlike spec story 7. Acceptable for a size pre-check before download; flagging only for owner awareness.
