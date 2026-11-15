# 12: Go live: production configuration and security checklist

Status: ready
Blocked by: 05, 06, 07, 09, 10
Spec stories: 32, 29, 31

## What to build
The production deployment is configured and checked so the PoC can be shared publicly: real secrets in Vercel environment settings, the Upstash integration connected, the GitHub token scoped, the Anthropic workspace spend limit set, the eval reference repositories pre-analysed so the landing's example opens instantly, and a deploy checklist in the repository that the owner can repeat.

## Acceptance criteria
- [ ] The app is live at its public URL and analyses a real public repository end to end (AC 17).
- [ ] The Anthropic key belongs to a dedicated workspace with a monthly spend limit of 10 € set in the console (checklist item, T5, T6).
- [ ] The GitHub token is fine-grained with read-only access to public repositories only (checklist item, T2).
- [ ] `GUIDED_TOUR_FAKES` is absent from the production environment (T9).
- [ ] On Vercel (`VERCEL_ENV` set), a request with no `x-vercel-forwarded-for` header falls into one shared "unknown" IP bucket instead of skipping the per-IP and burst limits (T6, ticket 07 follow-up).
- [ ] Decide whether the fixture server chunk traced into the function (dynamic import, never loaded without the flag) needs a build-time alias or stub (T9, ticket 03 follow-up).
- [ ] `git grep` and `git log -S` for `sk-ant-`, `ghp_`, `github_pat_` find nothing; `.next/static` of the production build contains no `sk-ant-` (AC 14, T5).
- [ ] `npm audit --omit=dev --audit-level=high` is clean on the deployed lockfile (T7).
- [ ] Response headers on the production URL match the threat model (T8).
- [ ] The production function region is the one next to the Upstash database.

## Seams under test
Seam 2 against the production URL (smoke test), plus the checklist.

## Notes
