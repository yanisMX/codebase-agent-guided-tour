# 06: Cached tours load instantly, concurrent requests share one analysis

Status: in-progress
Blocked by: 04
Spec stories: 24, 20

## What to build
After resolving the commit, the analysis core looks up the tour for `owner/repo@sha` before downloading anything. A hit returns the tour at once (the landing shows "Opening your tour..." and navigates), with no archive download and no model call, and counts against no limit. Concurrent requests for the same commit share one analysis: the first takes the in-flight lock, the others report a "waiting" stage and return the cached tour when it lands. The analysis keeps running if the browser disconnects, so a retry finds the result.

## Acceptance criteria
- [ ] A second request for the same repository and commit returns `cached: true` with zero Claude calls and zero archive downloads (AC 10, T6).
- [ ] Two concurrent requests for one commit cause exactly one archive download and one composition; both receive the same tour (T6).
- [ ] A lock left by a crashed analysis expires after 300 s and does not block later analyses (fake clock).
- [ ] The cache key is lowercase `owner/repo@sha`; `Owner/Repo` and `owner/repo` hit the same entry (T2).
- [ ] Only validated tours are written; a record read from the store is re-validated against the GuidedTour schema and an invalid one is treated as absent (T1).
- [ ] Closing the tab during an analysis does not stop it: the tour is cached and a later request gets it (e2e mode).

## Seams under test
Seam 1 (analysis core with in-memory store and fake clock); seam 2 for the cached instant load and the disconnect case.

## Notes
