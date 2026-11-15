# Deploy checklist

Repeatable go-live checklist for the guided tour (ticket 12). Do the sections in order. Each step says
what to do, the command when there is one, and what you should see. Nothing here needs a secret written
into a file or into git: real values live only in the Vercel project settings.

Conventions: the Vercel team is `yanismxs-projects`, the production URL is `https://agent-baseline.vercel.app`.
Run every command from the repository root. Replace the URL below if the project is renamed.

```bash
export APP_URL=https://agent-baseline.vercel.app
export SCOPE=yanismxs-projects
```

## 1. Anthropic: dedicated workspace and spend limit (T5, T6)

- [ ] In the Anthropic console, create a workspace used only by this app (for example "guided-tour"). Do not reuse the key of another project.
- [ ] In that workspace, set a monthly spend limit of 10 EUR (Settings, Limits). It is the last line of defence behind the per-analysis budget of $0.30, the 10 analyses per IP per day and the 10 analyses per day globally.
- [ ] Create an API key inside that workspace. Copy it once, straight into Vercel (section 2). Never paste it in a chat, a file or a commit.

Expected: the key is listed under the dedicated workspace, and the limit shows 10 EUR per month.

## 2. Vercel environment variables (production)

Set them in the Vercel dashboard (Project, Settings, Environment Variables), for the Production environment, and tick "Sensitive" when offered. A change only applies to the next deploy.

| Name | Required | Value |
|---|---|---|
| `ANTHROPIC_API_KEY` | yes | The key from section 1. Without it every analysis fails. |
| `IP_HASH_SALT` | yes | A random secret, generated as below. Without it analyses fail closed. |
| `GITHUB_TOKEN` | strongly recommended | A fine-grained token, see below. Without it GitHub allows 60 requests per hour for all of Vercel's shared egress IPs. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | yes for a shared cache | Created by the Upstash integration, see section 3. Without both, tours and counters live in memory per function instance only, so the limits do not hold. |
| `GUIDED_TOUR_FAKES` | must be absent | Test fakes. Never set it in production (T9). The app also refuses to start if it is set while `VERCEL_ENV` is `production`. |

Generate the salt (64 hex characters) and copy it from the terminal into the dashboard field. Do not save it in a file:

```bash
openssl rand -hex 32
```

`GITHUB_TOKEN`: create a fine-grained personal access token at https://github.com/settings/personal-access-tokens/new with:

- Resource owner: your own account.
- Repository access: "Public repositories (read-only)". Select no private repository and add no account or repository permission.
- Expiration: the shortest you are comfortable with (for example 90 days), and note the date to renew it.

A token that can reach private repositories is a failure of T2: regenerate it.

Check that the names are present and that the fakes flag is absent. This lists names only, never values:

```bash
vercel env ls production --scope "$SCOPE"
```

Expected: `ANTHROPIC_API_KEY`, `IP_HASH_SALT`, `GITHUB_TOKEN`, `KV_REST_API_URL`, `KV_REST_API_TOKEN` are listed, and `GUIDED_TOUR_FAKES` is not. Also confirm that no name starts with `NEXT_PUBLIC_`.

- [ ] `ANTHROPIC_API_KEY` set (Production).
- [ ] `IP_HASH_SALT` set (Production), generated with the command above.
- [ ] `GITHUB_TOKEN` set (Production), fine-grained, public repositories read-only.
- [ ] `KV_REST_API_URL` and `KV_REST_API_TOKEN` set (section 3).
- [ ] `GUIDED_TOUR_FAKES` absent from every environment that serves traffic (Production and Preview).
- [ ] No variable name starts with `NEXT_PUBLIC_`.

## 3. Upstash Redis and the function region (T6)

The app talks to Upstash over HTTPS on every request, so the database and the function must be in the same area, otherwise each request pays a transatlantic round trip. The architecture assumes Vercel `iad1` (Washington, the Vercel default) and Upstash `us-east-1`.

- [ ] In the Vercel dashboard, Storage (or the Marketplace), add the Upstash Redis integration, create a free database in region `us-east-1` (N. Virginia), and connect it to this project for Production. This creates `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
- [ ] In Project, Settings, Functions, check the Function Region is `Washington, D.C., USA (East) - iad1`. Change it if not.
- [ ] Redeploy so the function picks up the variables (section 4).

Check both regions:

- Upstash: open the database in the Upstash console, the region is shown in its details ("Primary region"). It must be `us-east-1`.
- Function: after a deploy, the second field of the `x-vercel-id` header is the region that ran the function. Request a dynamic page (the landing is dynamic):

```bash
curl -sI "$APP_URL/" | grep -i '^x-vercel-id'
```

Expected: something like `x-vercel-id: cdg1::iad1::abcde-1700000000000-0123456789ab`, where `iad1` is in the middle (the first field is the edge location that received you and may differ).

## 4. Pre-deploy checks (local)

Run on the commit you are about to deploy, on a clean install:

```bash
npm ci
npm run check
```

Expected: typecheck, lint, tests, `npm audit --omit=dev --audit-level=high` and the secret grep all pass.

Build without the test flag and make sure the fixtures are not in the function and no secret is in the browser bundle:

```bash
env -u GUIDED_TOUR_FAKES npm run build
node scripts/check-secrets.mjs
find .next/server -name '*fixture*' -o -name '*scripted*'
grep -rlE 'fixtures/valid|HOSTILE_TEXT' .next/server || echo "no fixture data in the server build"
```

Expected: `secret grep: clean (tracked files, history of all branches, .next/static)`, no file listed by `find`, and the last line prints "no fixture data in the server build". (If `.next` was built with `GUIDED_TOUR_FAKES=1` for the end-to-end tests, rebuild as above first.)

## 5. Deploy

```bash
vercel deploy --prod --scope yanismxs-projects
```

Expected: the command prints the production URL; open it and check the landing loads.

## 6. Post-deploy checks

Response headers (T8). The landing and a tour page must both carry them:

```bash
curl -sI "$APP_URL/" | grep -iE '^(content-security-policy|x-content-type-options|referrer-policy|permissions-policy|strict-transport-security):'
```

Expected, all five present:

- `content-security-policy` with `default-src 'self'`, a `script-src` with a `nonce-`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'self'`.
- `x-content-type-options: nosniff`
- `referrer-policy: strict-origin-when-cross-origin`
- `permissions-policy: camera=(), microphone=(), geolocation=(), browsing-topics=()`
- `strict-transport-security` (added by Vercel).

No `x-powered-by` header should appear:

```bash
curl -sI "$APP_URL/" | grep -i '^x-powered-by' || echo "no x-powered-by: ok"
```

One real analysis end to end (this spends a few cents of real money and one daily slot). The response is a stream of JSON lines; the last line is the result:

```bash
curl -sN -X POST "$APP_URL/api/analyses" -H 'content-type: application/json' -d '{"url":"https://github.com/pmndrs/zustand"}'
```

Expected: `stage` lines, then a final `{"type":"tour","href":"/tour/pmndrs/zustand/<sha>","cached":false}`. Open `$APP_URL` plus the `href` in a browser and read the first step. A `refused` or `failed` final line means a variable is wrong: check section 2 and the Vercel function logs (the log line has a request id and an outcome, never a secret).

Pre-warm the evaluation repositories so the landing's "Try an example" opens instantly. Each uncached analysis takes 30 to 60 seconds and takes one of the 10 daily per-IP slots and one of the 10 daily global slots; a repository already cached costs nothing. Run these one after the other (zustand was done above, so it answers `cached: true` the second time):

```bash
curl -sN -X POST "$APP_URL/api/analyses" -H 'content-type: application/json' -d '{"url":"https://github.com/pmndrs/zustand"}' | tail -n 1
curl -sN -X POST "$APP_URL/api/analyses" -H 'content-type: application/json' -d '{"url":"https://github.com/mswjs/msw"}' | tail -n 1
curl -sN -X POST "$APP_URL/api/analyses" -H 'content-type: application/json' -d '{"url":"https://github.com/honojs/hono"}' | tail -n 1
```

Expected: each prints a `tour` line. The tours are cached for 30 days, per commit: when a repository gets a new commit, its tour is built again on the next request, so repeat this step after you change the example or after a month. If hono prints `refused` with `too_expensive`, leave it: only zustand is needed for the landing.

Secrets (T5). Tracked files, the history of every branch, and the browser bundle of the build you deployed. These use the patterns kept in `scripts/check-secrets.mjs`, so no secret prefix is written here:

```bash
node scripts/check-secrets.mjs
```

Expected: `secret grep: clean (tracked files, history of all branches, .next/static)`. It needs a fresh production build in `.next` to cover the browser bundle (section 4). Also check that no `.env` file is tracked:

```bash
git ls-files | grep -E '(^|/)\.env' | grep -v '^\.env\.example$' || echo "no .env tracked: ok"
```

Dependencies (T7), on the deployed lockfile:

```bash
npm audit --omit=dev --audit-level=high
```

Expected: `found 0 vulnerabilities`, exit code 0.

- [ ] The app is live at the production URL and analysed a real public repository end to end.
- [ ] The headers above are present on the production URL.
- [ ] `x-vercel-id` shows the function in `iad1`, and the Upstash database is `us-east-1`.
- [ ] Zustand (and msw) tours are cached; "Try an example: pmndrs/zustand" opens the tour at once.
- [ ] Secret grep clean, `npm audit` clean.
- [ ] The Anthropic workspace spend limit still reads 10 EUR per month, and the usage page shows the analyses you just ran.

## 7. Rotation and incident

- A key or token leaked: revoke it in the Anthropic console or on GitHub first, then create a new one, update it in Vercel and redeploy.
- Changing `IP_HASH_SALT` resets everyone's daily counters (old hashes no longer match). That is harmless and is the way to clear them in an emergency.
- Spend looks wrong: lower the Anthropic workspace limit, or remove `ANTHROPIC_API_KEY` in Vercel and redeploy: every analysis then fails with the generic error and no model call is made.
