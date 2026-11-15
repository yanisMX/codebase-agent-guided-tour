# 12: Go live: production configuration and security checklist

Status: done
Blocked by: 05, 06, 07, 09, 10
Spec stories: 32, 29, 31

## What to build
The production deployment is configured and checked so the PoC can be shared publicly: real secrets in Vercel environment settings, the Upstash integration connected, the GitHub token scoped, the Anthropic workspace spend limit set, the eval reference repositories pre-analysed so the landing's example opens instantly, and a deploy checklist in the repository that the owner can repeat.

## Acceptance criteria
- [x] The app is live at its public URL and analyses a real public repository end to end (AC 17).
- [x] The Anthropic key belongs to a dedicated workspace with a monthly spend limit of 10 € set in the console (checklist item, T5, T6).
- [x] The GitHub token is fine-grained with read-only access to public repositories only (checklist item, T2).
- [x] `GUIDED_TOUR_FAKES` is absent from the production environment (T9).
- [x] On Vercel (`VERCEL_ENV` set), a request with no `x-vercel-forwarded-for` header falls into one shared "unknown" IP bucket instead of skipping the per-IP and burst limits (T6, ticket 07 follow-up).
- [x] Decide whether the fixture server chunk traced into the function (dynamic import, never loaded without the flag) needs a build-time alias or stub (T9, ticket 03 follow-up).
- [x] `git grep` and `git log -S` for `sk-ant-`, `ghp_`, `github_pat_` find nothing; `.next/static` of the production build contains no `sk-ant-` (AC 14, T5).
- [x] `npm audit --omit=dev --audit-level=high` is clean on the deployed lockfile (T7).
- [x] Response headers on the production URL match the threat model (T8).
- [ ] The production function region is the one next to the Upstash database.

## Seams under test
Seam 2 against the production URL (smoke test), plus the checklist.

## Notes

Branch: `worktree-agent-a5951f440528daf04` (the worktree branch the orchestrator gave me, based on main at 148a5b9; not renamed to `ticket/12-...`). Code and document part only; the owner does the console and Vercel settings, the orchestrator deploys and pre-warms.

Built:
- Unknown-IP bucket (seam 1, `src/core/daily-limits.test.ts`, 2 new tests): `AnalyserDeps.onVercel`, set by the composition root from `Boolean(VERCEL_ENV)`, makes `createLimitsGate` key a request with no `x-vercel-forwarded-for` as the string "unknown" (HMAC with the salt like any IP, so no raw value in any key; one shared burst counter and one shared daily counter). Off Vercel (local, e2e) the old rule stays: per-IP limits skipped, global cap applies. On Vercel without a salt the request fails closed, as for any IP.
- T9 decision: build-time stub. `next.config.ts` now exports `buildNextConfig(env)`; unless the build runs with `GUIDED_TOUR_FAKES=1`, `turbopack.resolveAlias` points `@/adapters/fixture-github`, `fixture-repos` and `scripted-claude` to `src/adapters/fakes-excluded.ts` (every export throws "Test fakes are not part of this build"). Playwright's `webServer.env` sets the flag for its build, so the e2e suite keeps the real fixtures; Vercel builds without it, so the production function does not contain them. A build without the flag but a runtime flag now throws (fail closed) on top of the existing `VERCEL_ENV` guard. Test: `src/server/fixture-exclusion.test.ts` (2 tests on the config).
- Evidence (production build `env -u GUIDED_TOUR_FAKES npm run build`, 2026-11-15): before the change, `.next/server/chunks` held `src_adapters_fixture-github_*`, `fixture-repos_*`, `scripted-claude_*` chunks (and the `ssr/` copies), and `route.js.nft.json` traced them. After: `find .next/server -name '*fixture*' -o -name '*scripted*'` lists 0 files; `grep -rlE 'fixtures/valid|HOSTILE_TEXT|javascript:alert' .next/server` finds 0 files (the fixture data is gone); `.nft.json` files no longer mention fixture-repos, fixture-github or scripted-claude, and the only chunk with the stub's error message is `fakes-excluded`; `.next/static` has none. The export names `e2eFixtureRepos` / `createScriptedClaude` still appear in the composition-root chunk and the stub (names only, no data).
- Landing: `example-step.tsx` is now an async server component calling `highlight()` and the real `CodePane` (new `compact` prop: no sticky full-height column, 18 rem scroll region; the tour page is unchanged). Same region label "Code of src/vanilla.ts", same text. Added one assertion to `e2e/landing-page.spec.ts` (more than 20 `.tok` spans in the example). Landing e2e and the four axe tests (390/1440, light/dark) pass.
- `docs/deploy-checklist.md`: sections for the Anthropic workspace and 10 EUR limit, Vercel variables (salt generation with `openssl rand -hex 32`, fine-grained read-only token, KV_REST_API_*, fakes absent), Upstash and function region with how to check both (`x-vercel-id` second field), pre-deploy checks, `vercel deploy --prod --scope yanismxs-projects`, post-deploy (headers, one real analysis, pre-warm, secret greps, `npm audit`), rotation. No secret prefix is written in it.
- `scripts/check-secrets.mjs` (the one place allowed to hold the patterns): history check now uses `git log --all -G` over the three patterns (was `-S` on one), and when `.next/static` exists it greps it for the three patterns. Checked by planting an assembled pattern in `.next/static` (exit 1, then removed, exit 0). The checklist uses this script so its commands carry no prefix.

Secret greps and audit (2026-11-15, this branch):
- `git grep -I -E <the three patterns>` over tracked files: only prose that names the patterns (the threat-model skill, `architecture.md` T5, and this ticket's acceptance line). No key-like value. `scripts/check-secrets.mjs` excludes `docs` and `.claude` for exactly this reason and passes.
- `git log --all -G <patterns>` and `-S <first pattern>`: one hit, `a9bc42d` (the commit that added those same prose files). Excluding `docs` and `.claude`, as the script does: nothing.
- `.next/static` of the production build: no match for any of the three patterns.
- `npm audit --omit=dev --audit-level=high`: found 0 vulnerabilities, exit 0.
- No `.env*` file tracked except `.env.example`.

Pending (owner or post-deploy, left unticked):
- The app is live and analyses a real public repository end to end (deploy by the orchestrator, then `curl` in checklist section 6).
- Anthropic dedicated workspace with the 10 EUR monthly limit (owner, console).
- GitHub token fine-grained, public repositories read-only (owner).
- `GUIDED_TOUR_FAKES` absent from the production environment (owner; `vercel env ls production --scope yanismxs-projects`).
- Response headers on the production URL match T8 (curl after deploy).
- Function region next to the Upstash database (owner; the checks are in section 3).
- Pre-warm pmndrs/zustand (needed for the landing's example), mswjs/msw, honojs/hono after deploy; uses up to 3 of the 10 global daily slots. hono was refused `too_expensive` at the old $0.20 budget (estimate $0.253); at $0.30 it should pass, otherwise skip it.
- `.vercelignore` excludes `docs/`, so the checklist is not in the deployed bundle (intended).

Follow-ups:
- Atomic `incr` with TTL on real Upstash and the missing-header bucket on real Vercel are only covered by memory-store tests; the first production smoke test covers the first, the second cannot be triggered by a normal request.
- Preview deployments build without the flag too, so fakes cannot be used on Vercel previews; if a preview with fakes is ever wanted, set the flag at build time for that environment only.
- Manual VoiceOver pass on the landing is still due (ticket 10).

- Orchestrator, 2026-11-15, go-live: production redeployed (agent-baseline-mk10u1tt9) after the owner fixed the `ANTHROPIC_API_KEY` value in Vercel (the first deploy failed every Claude call with 0 tokens; the same build worked locally with the local key). Env names checked with `vercel env ls production`: ANTHROPIC_API_KEY, IP_HASH_SALT, GITHUB_TOKEN, KV_REST_API_*; no GUIDED_TOUR_FAKES. Owner confirmed the dedicated workspace with a 10 € monthly limit and the fine-grained read-only token.
- Real analyses on production (pre-warm): pmndrs/zustand 15 files, $0.026, 19.9 s; mswjs/msw 100 files, $0.072, 31.1 s; honojs/hono 189 files, $0.141, 41.7 s (passes with the $0.30 budget). A second request for each returns `cached: true` in about 1 s. Tour pages return 200; an unknown tour returns 404. Production headers: CSP with nonce, nosniff, Referrer-Policy, Permissions-Policy, HSTS, `cache-control: no-store` on the route.
- Pending (owner, non-blocking): function region is iad1 (`x-vercel-id`); confirm the Upstash database region in the Upstash console and align if far apart.
- Follow-up for review: an upstream Claude error is logged as `invalid_tour`; log the upstream status category (e.g. 401, 429) instead, without any upstream body (T8).
