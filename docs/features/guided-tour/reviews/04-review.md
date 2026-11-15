# Review 04

Status: clean
Fixed point: 289b59e (review 03) to 5534742, plus orchestrator follow-ups in the commit that adds this file

## Standards

**Result:** done. `tsc --noEmit` and `eslint src e2e` clean, vitest 242/242, `e2e/site-nav.spec.ts` 23/23. All review 03 findings fixed (blocking 1: the dialog has its own `AnnouncerProvider`, so `UrlForm` announces into a region inside `<dialog>`; non-blocking 1 to 8 fixed). The new scrim, not-found and dot-repo tests fail on the old code.

**Blocking:** None

**Non-blocking:**
1. `e2e/site-nav.spec.ts:59`: `waitForLoadState("networkidle")` adds nothing since `toHaveCount(0)` retries. Fix: delete. **Done by the orchestrator.**
2. `src/web/tour-path.ts:1` imports `@/core/url`, which pulls `@/config` into the client bundle. Fix: a dependency-free module. **Done by the orchestrator: `src/core/repository-name.ts`, re-exported from `core/url.ts`.**
3. `src/components/tour-missing.tsx:16-23`: module-level boolean; harmless while only one of not-found or error renders. Fix if wanted: a mount counter.
4. `e2e/site-nav.spec.ts:92-98`: the live-region test checks where the region sits, not where messages go. Fix: submit from the dialog and assert the inner region gets the first stage label.
5. `src/components/tour-view.tsx:26-27`: double blank line. **Done by the orchestrator.**

**Worst issue:** the config object in the client bundle (layering slip, fixed).

## Spec

**Result:** done. 17 of 17 requirements still implemented; every review 03 finding addressed; no regression in AC1 to AC17.

**Blocking:** None

**Non-blocking:**
1. `TourMissingMarker` / `useTourMissing` is implementation detail for story 28a and the security fix, not new behaviour. During SSR and hydration the chips are hidden by CSS only.
2. Carried over for the owner: AC15 does not list the bar (story 28a does); design.md's "one section per screen" wording against the polish note (the note now states the sections are deliberately not full-screen); `error.tsx` has no e2e test.

**Worst issue:** None blocking.

## Security

**Result:** done
**Threats:** T1 holds, T2 holds, T3 n/a, T4 holds, T5 holds, T6 n/a, T7 holds, T8 holds, T9 n/a, T10 n/a, T11 n/a, T12 holds

`parseRepositoryUrl` behaviour is unchanged (same expression, same position). Nav context is stricter: core validator, hostile-segment table test, chips removed from the DOM on not-found and error after hydration, `geist` in the Stack table.

**Blocking:** None

**Non-blocking:**
1. T4, `url-form.tsx:122`: `window.location.assign(terminal.href)` ran even when `parseTourPath` did not match. Defence in depth. **Done by the orchestrator: a non-matching href now shows the failed state and never navigates.**
2. Info: client components pulled `@/config` through `@/core/url`; no secrets. **Fixed with `repository-name.ts`.**
3. `.gitignore` still ignores `.env`, `.env.*` with `!.env.example`.

Audits: `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; secret greps clean; no `.env` added; no raw HTML sinks; CSP and headers unchanged.

**Worst issue:** the unchecked `assign` (fixed).

## Orchestrator verification after the follow-ups

`npm run check`: typecheck, lint, vitest 242/242, audit 0, secrets clean. Full e2e (`E2E_PORT=3124`): 144 passed.
