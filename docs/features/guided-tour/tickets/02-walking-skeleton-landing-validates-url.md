# 02: Walking skeleton: deployed landing page that validates a repository URL

Status: ready
Blocked by: None
Spec stories: 1, 2, 3, 32

## What to build
The app exists and is deployed at a public URL. A Contributor opens the landing page, pastes a URL into the "GitHub repository URL" field and submits. The browser opens the streaming analysis request; the analysis core parses the URL and, for anything that is not a GitHub repository URL, the landing shows the "That doesn't look like a GitHub repository URL" refusal inline under the field, value kept, focus on the field. A valid URL reaches the core, which for now ends with a `failed` outcome (later tickets fill the pipeline). This ticket sets up the project skeleton every later ticket builds on: config module, composition root, analysis core interface with its outcome types, in-memory store, request proxy with security headers, the fixed error list, CI checks.

## Acceptance criteria
- [ ] The app is deployed on Vercel at a public URL and the landing page loads there (AC 17, first deploy).
- [ ] Every accepted URL form of story 2 (`https://github.com/owner/repo`, with `.git`, trailing slash, `/tree/<branch>`, `www.github.com`) is parsed to the same owner and repo; the attack URLs of the T2 catalog (metadata IP, `github.com.evil.example`, credentials, port, `..`, non-https, missing owner or repo, over 300 chars) are refused as `invalid_url` (T2).
- [ ] A refused URL causes no network call: seam 1 asserts the fixture GitHub adapter recorded zero calls (T2, AC 2).
- [ ] The analysis route rejects a body over 2 KB and a body that is not `{ url: string }`, with the generic failure shape and a request id (T8).
- [ ] The route streams NDJSON lines ending in exactly one `tour`, `refused` or `failed` line; error responses never contain an upstream message, stack trace or server path (T8).
- [ ] Every response carries the CSP with a per-request nonce, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` from the threat model; Playwright asserts them on `/` and sees no CSP violation in the console (T8).
- [ ] Secrets are read only in the server-only composition root; `.env.example` lists `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `IP_HASH_SALT` and the Upstash variables with placeholder values; no `NEXT_PUBLIC_` secret exists (T5).
- [ ] Every limit and model setting from the Limits table lives in the one config module (T6).
- [ ] CI (or the `npm run check` script used before deploy) runs typecheck, lint, Vitest, `npm audit --omit=dev --audit-level=high` and the T5 secret grep, using `npm ci` on a committed lockfile (T5, T7).
- [ ] Playwright: invalid URL shows the inline error tied to the field with `aria-describedby`, focus on the field, value preserved.

## Seams under test
Seam 1 (analysis core `analyse`, with fixture GitHub and in-memory store) for URL parsing; seam 2 (browser) for the landing form and headers. The URL parser also has its own table test (allowed in architecture.md).

## Notes
