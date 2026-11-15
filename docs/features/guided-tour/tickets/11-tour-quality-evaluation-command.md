# 11: Tour quality evaluation command

Status: ready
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
