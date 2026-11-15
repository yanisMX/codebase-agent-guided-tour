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

Branch: `ticket/06-cached-tours-and-in-flight-sharing` (worktree branch `worktree-agent-a8bdb8d2f0b8fe292` was the starting point), based on `main` (main merged in for the KV_REST_API_* store variables).

Built: in `src/core/analyser.ts` the T6 order is now explicit and separated: step 3 cache lookup (`readCachedTour`, shared with `loadTour`, re-validates with the GuidedTour schema, invalid = absent), a marked empty slot for step 4 (ticket 07: peek daily IP limit and global cap), step 5 in-flight lock, then `analyseHeld` (steps 6 to 9, run only while the lock is held). `AnalyserDeps.sleep` is optional (tests advance a fake clock with it). Landing: `src/components/opening-tour.tsx` and a new `opening` state in `url-form.tsx` shown on a `cached: true` tour line.

Decisions:
- Lock: `setIfAbsent(lock:v1:owner/repo@sha, requestId, 300 s)`. A loser emits `waiting` once and polls every `ttl.lockPollMs` (3 s): cache first (return `cached: true`), then try to take the lock itself (so a crashed owner is replaced when its lock expires). After taking the lock the cache is read once more (the owner may have finished in between). A waiter gives up at the 280 s deadline with `failed` (log reason `lock_wait_timeout`). The lock is deleted in a `finally` only if it still holds our request id.
- Waiting time counts against the 280 s deadline (`started` is the request start).
- Disconnect: already handled by the route (`after()` keeps the detached analysis alive); covered by an e2e test (tab closed, retry gets `waiting` then `cached: true`).
- The opening panel: heading "Opening your tour...", line "{owner/repo} at commit {7-char sha}", no stages, focus on heading, live region "Opening your tour". Navigation stays `window.location.assign` (ticket 08 behaviour), not `router.push`.
- E2E: new `fixtures/cached` and `fixtures/abandoned` (4 s scripted summaries). `fixtures/slow` and `fixtures/stalled` get `freshShaPerResolve` (new fixture GitHub option) because the e2e server now caches and locks per commit, so repeated progress tests on one repository would otherwise share a lock or hit the cache. Playwright locators wait for a pending navigation, so the panel test records the panel from inside the page (MutationObserver and focusin through an exposed binding), like ticket 08 does for announcements; axe is not run on this panel (it is on screen for milliseconds).

Follow-ups:
- Ticket 07 inserts its peek at the marked step 4 slot and its consume inside `analyseHeld` after the cost pre-check.
- Real Upstash: the lock and cache are only truly shared across instances once the store is Upstash (not exercised here: tests use the in-memory store).
