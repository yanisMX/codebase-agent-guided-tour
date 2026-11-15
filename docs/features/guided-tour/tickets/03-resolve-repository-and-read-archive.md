# 03: Resolve the repository and read its archive, with clear refusals

Status: done
Blocked by: 02
Spec stories: 4, 5, 6, 7

## What to build
For a valid URL, the analysis core asks GitHub for the repository, resolves the default branch to a commit SHA, downloads the single archive and reads it as a stream into the archive listing, the source file contents and `package.json`. Repositories that are private or missing, not TypeScript/JavaScript, without `src/`, `app/` or `lib/`, above 200 source files, or too large are refused, each with its own message on the landing page (copy from design.md). The browser sees the "downloading" and "reading the structure" stages. A repository that passes still ends in `failed` until ticket 04.

## Acceptance criteria
- [ ] Missing and private repositories both produce `not_found` and the "We can't see that repository" message; no archive is downloaded (AC 3, T2).
- [ ] The archive is fetched once per uncached analysis from a URL the server builds from the validated owner, repo and SHA; the download follows at most 1 redirect and only to `https://codeload.github.com/`; a redirect elsewhere or a second redirect is refused (adapter test with injected fetch) (AC 5, T2).
- [ ] The `Authorization` header is sent to `api.github.com` only, never to codeload (T2, T5).
- [ ] Fixtures: no root folder → `no_source_roots`; roots with only non-TS/JS files → `not_typescript`; 201 source files → `too_many_files` with `count: 201`; each shows its distinct design.md message, and no model is called (AC 3).
- [ ] Only source files under `src/`, `app/`, `lib/` with TS/JS extensions are counted; `node_modules`, `dist`, `build`, `out`, `.next`, `coverage`, `vendor`, lockfiles, `*.d.ts`, `*.min.*`, test files (`*.test.*`, `*.spec.*`, `__tests__/`), generated files and files over 128 KB are excluded (AC 4).
- [ ] Archive limits from the Limits table (compressed 25 MB checked on `Content-Length` and while reading, uncompressed 100 MB, 20,000 entries, 1.5 MB total source, 20 s) abort the stream on the first breach with `too_large`; the gzip-bomb fixture aborts without buffering the uncompressed output (T3).
- [ ] Traversal (`../../x`), absolute-path, backslash, symlink and hardlink fixture entries never appear in the archive listing and are never read (T3).
- [ ] Nothing is written to disk while reading the archive (T3).
- [ ] An upstream GitHub failure ends in `failed` with a request id, and the log line holds the category, not the upstream body (T5, T8).

## Seams under test
Seam 1 (analysis core with fixture GitHub archives and in-memory store); the GitHub adapter's redirect policy test; seam 2 for the refusal messages on the landing.

## Notes

Branch: `ticket/03-resolve-repository-and-read-archive`, based on `main` (commit "03: ...").

Verification: `npm run check` green (typecheck, lint, Vitest 88 tests in 6 files, audit clean, secret grep clean); `npm run test:e2e` 28 Playwright tests green (production build, `GUIDED_TOUR_FAKES=1`).

Built: `src/core/archive.ts` (archive reader: gunzip then tar-stream, in memory, every Limits row), `src/core/source-filter.ts`, `src/adapters/github.ts` (production adapter, token optional), real fixture GitHub (`src/adapters/fixture-github.ts`, `fixture-repos.ts`) over archives built in memory by `test/fixtures/archives.ts`, `RefusalAlert` with the design.md copy, stage text on the landing. New runtime dependency: `tar-stream` (in the Stack table, T7).

Decisions:
- Seam 1 observes the archive result through refusals and a `sourceFiles`/`sourceBytes` count on the log line (counts only). The archive listing itself is not in any outcome until ticket 04, so "never listed, never read" for unsafe entries is also asserted in a narrow test of `readArchive` (`src/core/archive.test.ts`). Fixture archives are generated at test time rather than committed as binaries.
- The archive listing is the list of kept source files (after the filter), not every file in the archive. The tour validator (ticket 04) therefore cannot cite README or `package.json`.
- Zero source files after the filter, with at least one root folder, gives `not_typescript` (also when the only TS files are tests or `.d.ts`). The copy is slightly off for that case; a distinct refusal would need a spec decision.
- Every archive limit breach, the 20 s wall clock and the metadata `size` pre-check give `too_large`. A malformed gzip or tar gives `failed` (log reason `unreadable_archive`), not a refusal.
- `too_many_files` is decided from headers only past file 200 (bodies are drained, count continues); 200 files exactly passes, 201 refuses with `count: 201`. It wins over `too_large` for source bytes because bodies stop being counted after 200.
- Redirect policy in the adapter: manual redirect from `api.github.com/.../tarball/<sha>`, location must have origin exactly `https://codeload.github.com` with no credentials; the codeload request has no `Authorization` and `redirect: "manual"`, so a second redirect is not followed and is `upstream_error`. The header phase of both requests uses the 10 s metadata timeout; the body is bounded by the reader's 20 s.
- `AnalysisConfig` is now a widened type (plain `number` leaves) so tests can inject smaller limits; `config` itself. Haiku batch limits are still the old values (ticket 05 owns them).
- Composition root: `getAnalyser()` is now async; fixture adapters are loaded by dynamic import behind `GUIDED_TOUR_FAKES=1` (T9 follow-up of ticket 02). A source test asserts no static import of fixtures. Playwright sets `GUIDED_TOUR_FAKES=1` in `webServer.env`; ticket 02's e2e tests that used `owner/repo` now use `fixtures/valid`.
- Landing focus moved from `setTimeout` to a `useEffect` on status: the `setTimeout(0)` raced React's render and failed for refusals returned before any stage line.

Follow-ups:
- T9 residual: with a dynamic import, Next still emits the fixture code as a separate server chunk (`.next/server/chunks/src_adapters_fixture-repos_*.js`) and traces it into the function. It is never loaded unless the flag is set, and the flag is refused on production, but "excluded from the production bundle" is only met for the browser bundle and the static import graph. Fully excluding it needs a build-time switch (for example a separate Playwright build with the fixtures aliased in, or `outputFileTracingExcludes` plus a stub). Left for ticket 12 or the review.
- Not verified against the real GitHub (no token, network not used in tests): the adapter is covered by an injected `fetch`. A smoke run of `getRepository`/`openArchive` on a small public repository is worth doing in ticket 11's eval runner.
- The "downloading" and "reading the structure" stage text on the landing is not asserted in a browser test (fixtures answer in milliseconds); the stages are asserted on the NDJSON stream. The full four-stage `AnalysisProgress` panel belongs to ticket 04 or later.
- Memory is bounded by streaming and the 1.5 MB source cap, but there is no automated heap measurement for the gzip bomb; the test asserts it aborts as `too_large`.

- Orchestrator, 2026-11-15: smoke run of the production GitHub adapter (unauthenticated) against real GitHub: pmndrs/zustand and honojs/hono read OK in about 2.5 s; a missing repository gives `not_found`; psf/requests gives `not_typescript`. Open questions settled with the recommended answers: T9 fixture chunk accepted for the PoC, re-checked in ticket 12; `not_typescript` copy kept for "only tests or .d.ts"; listing = kept source files only.
