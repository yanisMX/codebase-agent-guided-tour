# 03: Resolve the repository and read its archive, with clear refusals

Status: ready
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
