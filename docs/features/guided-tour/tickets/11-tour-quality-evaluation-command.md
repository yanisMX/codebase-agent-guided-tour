# 11: Tour quality evaluation command

Status: in-progress
Blocked by: 05
Spec stories: 34

## What to build
`npm run eval` runs the real analysis core (real GitHub and Claude, in-memory store) on a fixed set of 3 to 5 reference repositories pinned to a commit, each with its expected key files and reference tour order, and prints per repository: file validity rate, key-file recall, order agreement, quality score and cost, plus totals. It is run on demand by the owner and costs real money.

## Acceptance criteria
- [ ] The reference set lists repository, pinned SHA, expected key files and reference order; the runner analyses exactly that SHA (AC 16).
- [ ] The report shows, per repository, file validity rate, quality score (mean of key-file recall and order agreement) and measured cost; scoring is unit-tested against a hand-computed example (AC 16).
- [ ] The run refuses to start without an explicit confirmation flag and prints the estimated total cost first (T6).
- [ ] Each analysis of the run stays within the $0.20 cost controls of ticket 05; the eval does not bypass the cost pre-check or the caps (T6).
- [ ] The report and logs contain no secret (T5).

## Seams under test
Seam 1 (the runner calls `createAnalyser(...).analyse`), plus a unit test of the scoring function.

## Notes

Branch: `ticket/11-tour-quality-evaluation-command`, based on `main`.

Built (all under `eval/`, nothing in `src/` touched, no hook needed in the core): `repos.json` (reference set), `score.ts` (pure scoring), `run-eval.ts` (runner, report), `main.ts` (flag, estimate, adapters), `cli.ts` (entry). `npm run eval -- --confirm-spend`. `vitest.config.mts` now also includes `eval/**/*.test.ts`. Tests: `eval/score.test.ts` (hand-computed example: reference A B C D, key files A B C E, tour B A C X D gives recall 3/4, order 5/6, quality 19/24) and `eval/run-eval.test.ts` (runner through `createAnalyser(...).analyse` with fixture GitHub and scripted Claude, pinned SHA, hand-computed cost 0.0042, cost-control refusal, flag, no secret in the report, shape of `repos.json`).

Reference set: `pmndrs/zustand` @ 9fed2eb2f3af672da9f7bf694b996df3831fc207, `mswjs/msw` @ 13fe000cc36f6bcf5d60483874e1d2f5b6e9256d, `honojs/hono` @ f6fbaf0299c48eea9e656e03e2ffe7ac755e8823 (HEAD on 2026-11-15). Key files and reference order were written by hand from reading the code at those SHAs, not copied from a model run (stated in the file). I checked that every key file exists at its SHA.

Decisions:
- Pinning: the runner wraps the GitHub adapter so `resolveCommit` returns the pinned SHA (architecture); `openArchive` then downloads exactly that commit. `analyse` has no new parameter.
- Fresh in-memory store and log per repository: no cache hit, no carry-over. The runner adds no cost logic and bypasses none: the analyser's own pre-check and caps apply (a test shows a too expensive repository is refused with zero model calls).
- Validity comes from the analyser's log line (`pathsChecked`, `pathsValid`), as the architecture says.
- Order agreement is Kendall tau on files shared with `referenceOrder`, scaled `(tau + 1) / 2`; with fewer than 2 shared files it is 0 (no evidence of order). A repository with no tour scores 0 on everything and counts in the mean, so failures are not hidden.
- Confirmation: without `--confirm-spend` the command prints the estimated total (sum of `estimatedCostUsd` in `repos.json`, rounded up from the ticket 01 spike) and exits 1 before building any adapter. Without `ANTHROPIC_API_KEY` it also exits 1 (the name only, never a value). A runner-level guard stops starting new repositories once measured spend reaches twice the estimate. The CLI reads only `ANTHROPIC_API_KEY` and optional `GITHUB_TOKEN`; the report holds repository names, percentages, cost and time only; a crash prints the error name only.
- Exit code: 0 all tours, 2 some repository without a tour, 1 not started.

Real run (once, 2026-11-15, unauthenticated GitHub, real Claude; total measured spend $0.104 of the $0.60 budget):

| repository | outcome | validity | recall | order | quality | cost | time |
|---|---|---|---|---|---|---|---|
| pmndrs/zustand | tour | 100% | 83% | 100% | 92% | $0.028 | 30.1 s |
| mswjs/msw | tour | 100% | 86% | 40% | 63% | $0.076 | 43.3 s |
| honojs/hono | refused: too_expensive | 0% | 0% | 0% | 0% | $0.000 | 1.4 s |
| TOTAL / mean | 3 repos | 67% | | | 52% | $0.104 | 74.8 s |

hono was refused by the ticket 05 pre-check: a follow-up zero-spend probe of hono alone (refused before any model call) showed the pre-check estimate is $0.253 against the $0.20 limit, while the spike measured $0.110 real for the same repository. So the pre-check is about 2.3x conservative on the largest reference repository, and the largest spike repository cannot be evaluated until that is resolved. Not worked around: the eval must not bypass the cap (T6). (The probe, run after the report, also added the pre-check estimate to the report row of refused repositories.)

Follow-ups:
- Decide for hono: recalibrate the estimator (it assumes 400-char summaries for every file and `max_tokens` output for every call, so it is a ceiling), or replace hono in `eval/repos.json` by a repository of around 120 to 150 files, or raise the cap for the eval only (not recommended: it is the production control).
- msw order agreement is low (40%): worth reading the tour before judging; the reference order is one reasonable path, not the only one.
- `estimatedCostUsd` in `repos.json` is hand-maintained; it was 0.03 / 0.07 / 0.13 and the real runs were 0.028 / 0.076.
- The secret grep only checks tracked files and history: `.env` is git-ignored and was sourced in one process only.
