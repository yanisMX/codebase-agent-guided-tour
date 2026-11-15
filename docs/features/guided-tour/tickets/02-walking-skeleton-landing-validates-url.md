# 02: Walking skeleton: deployed landing page that validates a repository URL

Status: done
Blocked by: None
Spec stories: 1, 2, 3, 32

## What to build
The app exists and is deployed at a public URL. A Contributor opens the landing page, pastes a URL into the "GitHub repository URL" field and submits. The browser opens the streaming analysis request; the analysis core parses the URL and, for anything that is not a GitHub repository URL, the landing shows the "That doesn't look like a GitHub repository URL" refusal inline under the field, value kept, focus on the field. A valid URL reaches the core, which for now ends with a `failed` outcome (later tickets fill the pipeline). This ticket sets up the project skeleton every later ticket builds on: config module, composition root, analysis core interface with its outcome types, in-memory store, request proxy with security headers, the fixed error list, CI checks.

## Acceptance criteria
- [x] The app is deployed on Vercel at a public URL and the landing page loads there (AC 17, first deploy).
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

Branch: `ticket/02-walking-skeleton-landing-validates-url` (commit "02: Walking skeleton ..."), based on the integration branch.

Verification: `npm run check` (typecheck, lint, Vitest 50 tests, `npm audit --omit=dev --audit-level=high`, secret grep) green; `npm run test:e2e` (Playwright, production build on port 3100) 15 tests green.

Open AC: "deployed on Vercel at a public URL" is NOT done. `vercel whoami` works but the account has two teams (`yanismx-s-team`, `yanismxs-projects`) and the CLI refuses to pick one non-interactively; choosing a team is the owner's decision. Everything is deploy-ready: no `vercel.json` needed, no env var required (see `.env.example`). Run `vercel deploy --yes --scope <team>` from the repo root.

Decisions:
- Landing sends every URL to the server (single source of truth for validation); no client-side check. Refusal `invalid_url` shows inline under the field (aria-describedby, aria-invalid, focus on field, value kept). Other refusals show a placeholder alert until their tickets add copy.
- Seam 1 cannot observe owner/repo of a valid URL (outcome is `failed`), so owner/repo equality is asserted in the URL parser table test; via `analyse` valid forms are asserted "not refused", attacks "refused + zero GitHub calls".
- The route does not Zod-limit URL length: the core refuses over 300 chars as `invalid_url`, as the AC requires. Invalid body/oversize gives `{type:"failed", requestId}` with status 400/413.
- `maxDuration = 300` is a literal in the route (Next reads segment config statically); it mirrors `config.route.maxDurationSeconds`.
- Zod is not imported client-side: Zod 4 probes `Function("")`, which the production CSP reports as a violation. The client uses a hand-written line guard. Playwright found this.
- `next-themes` not installed: dark mode follows `prefers-color-scheme` via CSS tokens (no toggle, no inline script needing a nonce). System font stack instead of Geist (no extra dependency; design allows it). shadcn components Button, Input, Label hand-written in shadcn style plus `components.json`.
- Layout calls `await connection()` so pages render dynamically and get the per-request nonce.
- Composition root uses in-memory store and an always-failing GitHub adapter (fixtures when `GUIDED_TOUR_FAKES=1`); real adapters arrive with tickets 03, 04 and 06.

Follow-ups:
- Fixture adapters are statically imported by the composition root, so T9's "excluded from the production bundle" is not met yet (ticket 12 or the ticket adding the real fixtures: use dynamic import behind the flag).
- Upstash store adapter, Haiku/Sonnet adapters, `tour` page and `loadTour` storage come with later tickets.
- Pre-existing validator warning on `.claude/skills/prototype/UI.md` (over 100 lines, no Contents), not touched.

- Deployed by the orchestrator on 2026-11-15: Vercel project `agent-baseline`, team `yanismxs-projects`, production URL https://agent-baseline.vercel.app (200, security headers present). AC "deployed at a public URL" met. First deploy ran without `.vercelignore`; `.vercelignore` added after (68b600e), redeploy pending owner approval.
