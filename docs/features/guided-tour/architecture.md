# Architecture: Guided tour

Status: approved

## Overview

One Next.js app on Vercel (Hobby tier). The Contributor pastes a GitHub URL on the landing page; the browser opens one streaming request to `POST /api/analyses`; the route calls the **analysis core**, which reports progress stages as it runs and ends with a guided tour, a typed refusal, or a failure. A tour is stored in Redis (Upstash) under `owner/repo@sha` and read back by the tour page at `/tour/<owner>/<repo>/<sha>`.

Quality bar: **seed of the real product** (poc-brief). The analysis core, its adapters and the two screens are built properly and tested at the seams below; operations tooling stays minimal.

```mermaid
flowchart LR
  B[Browser] -- "POST /api/analyses (NDJSON stream)" --> R[Route handler]
  B -- "GET /tour/o/r/sha" --> T[Tour page, server component]
  R --> C[Analysis core]
  T --> C
  C --> GH[GitHub adapter]
  C --> CL[Claude adapter]
  C --> ST[Store adapter]
  GH --> API[api.github.com]
  GH --> CDL[codeload.github.com]
  CL --> ANT[Claude API]
  ST --> UP[(Upstash Redis)]
```

Request lifecycle of an uncached analysis:

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as Route
  participant C as Analysis core
  participant G as GitHub
  participant S as Store
  participant A as Claude
  B->>R: POST {url}
  R->>C: analyse(url, clientIp, onProgress)
  C->>C: validate URL (no network)
  C->>S: burst limit (incr)
  C->>G: repo metadata, resolve default branch to SHA
  C->>S: cache lookup owner/repo@sha
  C->>S: peek daily IP limit and global cap
  C->>S: acquire in-flight lock
  C-->>B: stage downloading
  C->>G: archive tarball (stream, limits)
  C-->>B: stage reading structure
  C->>C: static analysis, cost pre-check
  C->>S: consume daily IP slot + global slot
  C-->>B: stage summarising (n of N)
  C->>A: Haiku batches (parallel, 3 at a time)
  C-->>B: stage composing
  C->>A: Sonnet composition (structured output)
  C->>C: validate tour (retry once if budget and time allow)
  C->>S: put tour, release lock
  C-->>B: tour ready -> /tour/o/r/sha
```

## Stack

One choice per concern. Versions are the current releases checked on npm on 2026-11-15; the implementer pins what `create-next-app` and `npm install` resolve.

| Concern | Choice | Reason |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript | Expected by the brief; route handlers, server components and streaming in one app. |
| UI | shadcn/ui on Tailwind CSS 4 | Expected by the brief; components copied into the repo, accessible Radix primitives. |
| Theme | `next-themes` with `defaultTheme="system"`, no toggle | Follows system preference (story 27); supports a CSP nonce. |
| Hosting | Vercel Hobby, Fluid compute, Node.js runtime, `maxDuration = 300` on the analysis route | Free; 300 s is the Hobby default and maximum, enough for the estimated 60 to 150 s analysis (see Risks and spikes). |
| Store (cache, counters, locks) | Upstash Redis free tier, via the Vercel Marketplace integration, client `@upstash/redis` | Shared across serverless instances (T6 needs this); free tier is 500K commands/month, 256 MB, 10 MB per request: far above the PoC's needs. One store for every concern. |
| Claude | `@anthropic-ai/sdk` (TypeScript), `messages.parse` with `output_config.format` from `zodOutputFormat` | Structured outputs are stable for `claude-haiku-5-5` and `claude-sonnet-5-5`; no beta header. |
| Schema validation | Zod 4 | Used by the SDK helper; the same schemas validate model output, the request body and cached records. |
| Archive | `node:zlib` gunzip + `tar-stream` | Streaming tar parser, no disk; widely used, no install scripts (T3, T7). |
| Import extraction | Hand-written lexer over the source text (regex for `import`/`export … from`, `import()`, `require()`), no dependency | The TypeScript 7 package is the native port and its JS API is not a stable dependency to lean on; ES import syntax is regular enough, and fixtures pin the behaviour. |
| Syntax highlighting | Shiki 4, server-side, `codeToTokens` with dual themes `github-light` / `github-dark` (high-contrast variants if a token fails 4.5:1) | Confirms the design: no highlighter shipped to the client; tokens render as React spans, so no `dangerouslySetInnerHTML` anywhere (T4). |
| Fonts | `geist` (Vercel, OFL licence), `GeistSans` and `GeistMono` through `next/font` | The dark design system (design v2) sets Geist for text and code; fonts are self-hosted at build time, so no request to a font CDN (CSP unchanged). Official package, peer dependency `next` only, no install scripts (T7). |
| Unit and seam tests | Vitest | Fast, TypeScript native, fixture-driven tests at seam 1. |
| Browser tests | Playwright + `@axe-core/playwright` | Seam 2; responsive, dark mode, keyboard and axe checks. |
| Evaluation runner | `tsx` script, `npm run eval` | Runs the real core on reference repositories from the command line. |
| Logging | JSON lines to stdout (Vercel runtime logs) | No extra service; one log line per analysis carries usage and cost (story 33). |

Rejected: a job queue or Vercel Workflows (more moving parts than one streaming request needs; see ADR 0001), Postgres or Blob for tours (a second store for one JSON document per tour; see ADR 0002), `@upstash/ratelimit` (three counters with fixed windows are a few lines of `INCR`/`EXPIRE`), the token-counting endpoint (a network call per batch; a `chars / 3` estimate is conservative for code and free).

## Modules and interfaces

```mermaid
flowchart TB
  subgraph Web layer
    LP[Landing page + UrlForm client component]
    AR[POST /api/analyses route]
    TP[Tour page /tour/owner/repo/sha]
    PX[Request proxy: CSP nonce + headers]
  end
  subgraph Server
    CR[Composition root, server-only]
    CFG[Config: limits, prices, models]
  end
  subgraph Analysis core
    AN[createAnalyser -> analyse, loadTour]
    URLV[Repository URL parser]
    ARC[Archive reader]
    SA[Static analysis]
    SUM[Summaries stage]
    CMP[Composition stage + tour validator]
    COST[Cost estimator]
    GATE[Limits and cache gate]
  end
  subgraph Adapters
    GHA[GitHub adapter]
    CLA[Claude adapter]
    UPS[Upstash store]
    MEM[In-memory store]
    FAKE[Fixture GitHub + scripted Claude, tests and e2e only]
  end
  AR --> CR --> AN
  TP --> CR
  AN --> URLV & ARC & SA & SUM & CMP & COST & GATE
  CR --> GHA & CLA & UPS
  CR -.e2e mode.-> FAKE & MEM
  AN --> CFG
```

### Analysis core (the deep module)

Everything about fetching, filtering, static analysis, model calls, validation, cost control, caching and limits lives here. The web layer knows two methods.

Interface (load-bearing, so shown as types):

```ts
createAnalyser(deps: {
  github: GitHubPort; claude: ClaudePort; store: KeyValueStore;
  config: AnalysisConfig; now: () => Date; log: (line: LogLine) => void;
}): {
  analyse(req: { repoUrl: string; clientIp: string | null; requestId: string;
                 onProgress?: (e: ProgressEvent) => void }): Promise<AnalysisOutcome>;
  loadTour(ref: { owner: string; repo: string; sha: string }): Promise<GuidedTour | null>;
}

type AnalysisOutcome =
  | { kind: "tour"; tour: GuidedTour; cached: boolean }
  | { kind: "refused"; refusal: Refusal }
  | { kind: "failed"; requestId: string };

type Refusal =
  | { reason: "invalid_url" }
  | { reason: "not_found" }                      // missing or private: indistinguishable on purpose
  | { reason: "not_typescript" }
  | { reason: "no_source_roots" }
  | { reason: "too_many_files"; count: number }
  | { reason: "too_few_files"; count: number }   // fewer than 3 source files, before any model call
  | { reason: "too_large" }                      // archive or total source bytes over a limit
  | { reason: "too_expensive" }
  | { reason: "rate_limited"; retryAt: string }  // ISO time, next UTC midnight
  | { reason: "at_capacity"; retryAt: string };  // global daily cap reached

type ProgressEvent =
  | { stage: "downloading" | "reading_structure" | "composing" }
  | { stage: "summarising"; filesDone: number; filesTotal: number }
  | { stage: "waiting" };                        // another request is already analysing this commit
```

Invariants and error modes a caller must know:

- `analyse` never throws for anything an input or an upstream can cause; every such case is an outcome. It throws only on programmer error (a bug), which the route turns into `failed`.
- A `tour` outcome is always fully validated (see Composition stage); nothing else is ever cached or returned.
- A `refused` outcome is decided before any model call, except `rate_limited`/`at_capacity` lost on a race at the consume step, which is also before any model call. No refusal costs money.
- Progress events arrive in stage order; `summarising` repeats with growing `filesDone`. A cache hit emits no stage.
- `loadTour` validates its arguments with the same rules as the URL parser (plus `sha` = 40 lowercase hex) and returns `null` for anything invalid or absent; it never calls GitHub or Claude.
- Performance: an uncached analysis is expected to take 60 to 150 s and must finish within 280 s (internal deadline under the 300 s function limit). A cache hit costs 3 to 4 Redis commands and 2 GitHub API calls.

Alternatives considered for this interface:

1. **Chosen**: one `analyse` call returning a discriminated outcome, progress through a callback. Tests read like the spec: "given this URL and these fixtures, assert this outcome".
2. Rejected: an async iterator of events (`for await (const e of analyse(...))`) whose last event is the outcome. Natural for streaming, but every test must drain the iterator to assert one result, and "last event is special" is an invariant callers can get wrong.
3. Rejected: separate `resolve`, `checkLimits`, `analyse`, `getTour` methods. Shallower: the web layer would own the ordering of cost controls, which is exactly what T6 says must not be skippable.

Internal parts (internal seams, tested only through `analyse`/`loadTour` unless noted):

- **Repository URL parser**: string → `{owner, repo}` or `invalid_url` (rules under T2). Accepts `https://github.com/owner/repo`, trailing `/`, `.git`, `www.github.com`, and a `/tree/<anything>` suffix which is **ignored**: the tour is always of the default branch (see Open questions). Pure function; it also gets its own table test because the URL list is long.
- **Archive reader**: byte stream → archive listing + source file contents + `package.json`, or a refusal. Streams gunzip → tar, enforces every Limits row during streaming, normalises paths, filters source files. After the 200th source file it stops buffering bodies but keeps counting headers so the refusal can say how many files there are.
- **Source-file filter**: a path is a source file when it is under `src/`, `app/` or `lib/` at the repository root; has extension `.ts .tsx .mts .cts .js .jsx .mjs .cjs`; is not under any `node_modules`, `dist`, `build`, `out`, `.next`, `coverage`, `vendor` segment; is not `*.d.ts`, a test file (`*.test.*`, `*.spec.*`, or under a `__tests__` segment), `*.min.*`, `*.generated.*`, `*.gen.*`, a lockfile; and is at most 128 KB (a larger file is treated as generated and skipped). Root folders exist but no file passes the extension filter → `not_typescript`. No root folder → `no_source_roots`.
- **Static analysis** (no AI): file tree; import graph (relative specifiers resolved against the listing with the usual extension and `index` resolution; bare specifiers kept as external package names); `package.json` fields `name`, `description`, `main`, `module`, `exports`, `bin`, `scripts`; candidate entry points ranked: `package.json` targets mapped back to sources (`dist/x.js` → `src/x.ts` when present), then conventions (`src/index.*`, `src/main.*`, `src/cli.*`, `app/layout.*`, `app/page.*`, `lib/index.*`), then files with no importers.
- **Cost estimator**: the planned requests → estimated USD, using `ceil(chars / 1.8)` tokens (spike: `chars / 3` under-estimated by up to 50 %) and the prices in config (formula under T6).
- **Summaries stage**: groups source files into batches (≤ 25 files and ≤ 80,000 estimated input tokens per batch; with the `chars / 1.8` estimator the spike's worst batch measured about 0.9 × its estimate, so every Haiku request stays below Haiku's 100,000-token higher-price threshold), runs 3 batches at a time, one Haiku call each. A response that stops on `max_tokens` is a parse failure: that batch's files get empty summaries, no retry. Output schema: list of `{path, summary}`; each summary is truncated to 400 chars; a path not in the batch is dropped; a file with no summary gets an empty one. Haiku output is untrusted data: it only ever feeds the composition prompt as delimited data, never the page.
- **Composition stage**: one Sonnet call with the static analysis and the summaries, structured output (schema in Data model), then the **tour validator**: 5 to 10 steps (minimum `min(5, source files)` below 5 source files); each `path` is an exact member of the archive listing (set membership); paths unique; lengths within the caps. Invalid → one regeneration if the retry gate passes (measured spend so far + composition estimate ≤ $0.30, and ≥ 130 s left before the deadline), else `failed`.
- **Limits and cache gate**: owns the Redis key layout (Data model), the burst limit, the daily per-IP limit, the global daily cap, the cache and the in-flight lock.

### Ports and adapters

Each port has two adapters (production and fake), so each seam is real.

| Port | Interface (plain words) | Production adapter | Test adapter |
|---|---|---|---|
| `GitHubPort` | `getRepository(owner, repo)` → canonical owner and name, `private`, `sizeKb`, `defaultBranch`, or `not_found`. `resolveCommit(owner, repo, branch)` → 40-hex SHA. `openArchive(owner, repo, sha)` → `{ contentLength?, body: ReadableStream<Uint8Array> }`. Errors: `not_found`, `upstream_error`. | `fetch` against `https://api.github.com/repos/<owner>/<repo>`, `/commits/<branch>` (`Accept: application/vnd.github.sha`) and `/tarball/<sha>`; the tarball request uses `redirect: "manual"` and follows one redirect only to `https://codeload.github.com/`; `Authorization` is sent to `api.github.com` only; 10 s timeout on metadata calls. | Fixture GitHub: maps `owner/repo` to a fixture tarball under `test/fixtures/archives/` and canned metadata. |
| `ClaudePort` | `complete({ model, system, user, schema, maxTokens, timeoutMs })` → `{ ok: true, parsed, usage }` or `{ ok: false, error: "parse" | "upstream", usage? }`. No tools parameter exists on the port. | `@anthropic-ai/sdk` client created once with `maxRetries: 2`, `messages.parse` with `output_config.format = zodOutputFormat(schema)`, per-call `timeout`, thinking left off. | Scripted Claude: returns queued responses per model and records every request so tests can assert prompt shape (T1) and call counts (T6). |
| `KeyValueStore` | `get(key)`, `set(key, value, ttlSeconds)`, `setIfAbsent(key, value, ttlSeconds)` → boolean, `incr(key, ttlSeconds)` → new count (TTL set on first increment), `del(key)`. Values are strings. | `@upstash/redis` (REST) | In-memory map with an injectable clock (tests, local dev without Redis, e2e mode). |

Prompts are built inside the core, not in the Claude adapter, so the T1 controls are visible to seam-1 tests. Alternative considered: a domain port (`summarise(files)`, `compose(analysis)`) with prompts in the adapter. Rejected: the prompt rules (system vs user turn, delimiters) would sit behind the seam where seam-1 tests cannot see them.

### Composition root (server-only)

One module marked `import "server-only"` reads `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `IP_HASH_SALT` and the Upstash variables, builds the adapters and the analyser once per instance. When `GUIDED_TOUR_FAKES=1` it wires the fixture GitHub, scripted Claude and in-memory store instead (Playwright runs); it refuses to start in that mode when `VERCEL_ENV === "production"` (T9).

### Web layer

- **`POST /api/analyses`** (route handler, Node.js runtime, `maxDuration = 300`): reads a JSON body `{ url: string }` (≤ 2 KB body, URL ≤ 300 chars, Zod-checked), reads the client IP from `x-vercel-forwarded-for` (Vercel overwrites it; `null` locally), creates a request id, and returns an NDJSON stream (`Content-Type: application/x-ndjson`), one JSON object per line:
  - `{ "type": "stage", ... }` for each progress event;
  - then exactly one of `{ "type": "tour", "href": "/tour/o/r/sha", "cached": bool }`, `{ "type": "refused", "refusal": {...} }`, `{ "type": "failed", "requestId": "..." }`.
  The analysis promise is detached from the response stream and kept alive with Next's `after()`, so a closed tab or "Cancel and edit URL" does not waste a paid analysis: it finishes and is cached, and a retry finds it (cache or in-flight wait). Writes to a closed stream are ignored.
- **`/tour/[owner]/[repo]/[sha]`** (server component): `loadTour`; `null` → the "We couldn't find that tour" state; otherwise highlights each step's code with Shiki tokens on the server and passes plain data to the client navigation component. `?step=N` selects a step (`replaceState`, design Open question 3).
- **`/`** (landing): `UrlForm` client component reads the NDJSON stream with `fetch` + `ReadableStream` reader and drives `AnalysisProgress`, `RefusalAlert` and navigation on success.
- **Request proxy** (`proxy.ts` in Next 16, formerly `middleware`): generates a per-request nonce and sets the T8 headers on every response.
- **Model text rendering**: plain text only, plus inline code: the text is split on backticks and odd segments render inside `<code>`, all as React text nodes. No markdown library, no links, no HTML from model text.

### Config

One module holds every limit (Limits table), the model IDs (`claude-haiku-5-5`, `claude-sonnet-5-5`), prices per MTok, `max_tokens` per call, timeouts and TTLs. Nothing else hard-codes a number from the Limits table.

### Evaluation

`npm run eval` builds the analyser with the real GitHub and Claude adapters and the in-memory store (no cache, no limits carried over between runs), runs it on the reference set in `eval/repos.json` (3 to 5 public repositories pinned to a SHA, each with expected key files and a reference tour order), and prints per repository: file validity rate (steps whose path is in the archive listing, out of steps returned by the model before validation), key-file recall, order agreement (Kendall tau on the files shared with the reference order, scaled to 0..1), quality score (mean of recall and order agreement), cost in USD and duration. File validity is read from the tour validator's log line for the run (paths checked, paths valid), so the interface does not grow. To analyse a pinned commit without adding a parameter to `analyse`, the runner wraps the real GitHub adapter so that `resolveCommit` returns the pinned SHA. The eval spends real money from the same Anthropic workspace (counted by the monthly hard cap).

## Seams under test

Reuses the spec's two seams; no others.

| Seam | Interface crossed | Adapters | Covers |
|---|---|---|---|
| 1. Analysis core | `createAnalyser(deps).analyse(...)` and `.loadTour(...)` | Fixture GitHub, scripted Claude, in-memory store with a fake clock | AC 1 to 6, 10, 12, 13; threats T1, T2, T3, T6, T10 |
| 2. Browser | The deployed or locally running app, through Playwright | `GUIDED_TOUR_FAKES=1` composition (fixtures + scripted Claude + in-memory store), or a recorded tour seeded in the store | AC 7, 8, 9, 11, 15; T4, T8 |

Fixture archives (small real `.tar.gz` files built by a script in `test/fixtures/`): valid repo with `src/` and `package.json`; no `src/`/`app/`/`lib/`; only Python files under `src/`; 201 source files; path traversal entry (`../../x`), absolute path, symlink and hardlink entries; one 200 KB minified file; a gzip bomb (small compressed, over 100 MB uncompressed); a `README`/source file containing a prompt-injection string. Scripted Claude responses: valid tour; tour citing a non-existent file; tour citing a path by prefix (`src/`); malformed JSON; overlong `role`.

Two narrow internal tests are allowed because the cases are many and the behaviour is pure: the URL parser table and the GitHub adapter's redirect policy (with an injected `fetch`). Everything else goes through seam 1.

Static checks run in CI and before deploy: `tsc --noEmit`, ESLint, `npm audit --omit=dev --audit-level=high`, a secret grep (T5).

## Data model

**GuidedTour** (cached record, also the tour page's input; validated by a Zod schema on write and on read):

| Field | Content |
|---|---|
| `version` | `1` (bump invalidates old records through the key prefix) |
| `repo` | `owner`, `name` (canonical case from GitHub), `sha` (40 hex), `defaultBranch` |
| `generatedAt` | ISO time |
| `overview` | `summary` (≤ 600 chars), `parts`: 2 to 6 of `{ name ≤ 80, description ≤ 200 }` |
| `steps` | 5 to 10 of `{ path, label ≤ 60, role ≤ 280, why ≤ 400, githubUrl, code: { text, totalLines, truncated } }` |
| `usage` | per model input and output tokens, composition attempts, `costUsd`, `durationMs` (never shown to the Contributor) |

- `label` is the short role shown in the steps list (design: "role in 6 words max").
- `githubUrl` is built by the server: `https://github.com/<owner>/<name>/blob/<sha>/<path>`, each path segment URI-encoded.
- `code.text` is the file's first 500 lines (design: truncate at 500, confirmed); `totalLines` is the full count. Files are already ≤ 128 KB, so a record is at most about 1.3 MB.
- The steps count M is `steps.length`.

**Composition output schema** (what Sonnet returns, before the server adds `githubUrl` and `code`): `overview { summary, parts[] }`, `steps[] { path, label, role, why }`. Caps not expressible in the API's JSON schema (lengths, 5..10 items) are enforced by the Zod validator after parsing (the SDK helper moves them into descriptions).

**Redis keys** (all lowercase; `day` is the UTC date `YYYYMMDD`; `ipHash` is HMAC-SHA256 of the client IP with `IP_HASH_SALT`, hex):

| Key | Value | TTL |
|---|---|---|
| `tour:v1:<owner>/<repo>@<sha>` | GuidedTour JSON | 30 days |
| `lock:v1:<owner>/<repo>@<sha>` | request id | 300 s |
| `rl:burst:<ipHash>:<10-min bucket>` | count | 600 s |
| `rl:day:<ipHash>:<day>` | count | until next UTC midnight + 1 h |
| `cap:day:<day>` | count | 48 h |

No other data is stored. No raw IP, no URL history, no user identifier.

## Integrations

- **GitHub REST API** (`api.github.com`): 2 calls per request (repository, commit of the default branch) plus the tarball redirect. With the fine-grained token: 5,000 requests per hour; without it: 60 per hour per egress IP, which Vercel functions share, so the token is required in production. Private and missing repositories both return 404.
- **codeload.github.com**: tarball body, reached only through the single allowed redirect.
- **Claude API**: `claude-haiku-5-5` (summaries), `claude-sonnet-5-5` (composition). Prices (2026-11-15, per MTok): Haiku 5.5 $0.10 in / $0.50 out for prompts up to 100,000 tokens ($0.50 / $2.50 above); Sonnet 5.5 $2 in / $10 out. Observed workspace limits (spike, 2026-11-15, response headers): 13,000 RPM, 10M input and 2M output tokens per minute, far above one analysis, and no 429 over 16 calls; ramp limits can still return 429 on bursts, so batches run 3 at a time and the SDK retries twice.
- **Upstash Redis** (REST, region matched to the Vercel function region `iad1` / `us-east-1`).

## Threat model

### Assets

Anthropic API key, GitHub token, IP hash salt, spend budget (≤ $0.30 per analysis, 10 €/month), availability of the service, the Contributor's browser, the privacy promise (no personal data stored).

### Trust boundaries and entry points

```mermaid
flowchart LR
  B[Browser: untrusted input] -->|"URL string"| S[App server on Vercel]
  S -->|"server-built URLs only"| GA[api.github.com]
  S -->|"1 redirect max"| CD[codeload.github.com]
  CD -->|"tarball: untrusted bytes"| S
  S -->|"repo content as delimited data"| CL[Claude API]
  CL -->|"model output: untrusted"| S
  S <-->|"validated tours, counters"| R[(Upstash Redis)]
  S -->|"escaped text, server-built links"| B
```

Entry points:

- `POST /api/analyses`: JSON body `{ url }`; anyone on the internet; the only path that spends money.
- `GET /tour/[owner]/[repo]/[sha]` (`?step=N`): path segments and a number; anyone; reads Redis only.
- `GET /`: static landing; anyone.

No server actions, no other route handlers.

### Limits

| Limit | Value | Enforced in |
|---|---|---|
| Request body size | 2 KB | Analysis route (before parsing) |
| URL length | 300 chars | Repository URL parser |
| Burst requests per IP | 30 per 10 min | Limits and cache gate (before any GitHub call) |
| Analyses per IP per day | 10 (UTC day) | Limits and cache gate (peek before download, consume before first model call) |
| Global analyses per day | 10 (UTC day) | Limits and cache gate (same points) |
| Repository size from metadata | 250,000 KB (`size` counts git history, so it is a loose pre-check; the stream limits are the real ones) | Analysis core, after metadata |
| Archive compressed bytes | 25 MB (`Content-Length` and counted while reading) | Archive reader |
| Archive uncompressed bytes | 100 MB | Archive reader |
| Archive entries walked | 20,000 | Archive reader |
| Download + parse wall clock | 20 s | Archive reader |
| Redirects on download | 1, to `https://codeload.github.com/` only | GitHub adapter |
| Bytes per source file | 128 KB (larger: treated as generated, skipped and drained) | Source-file filter |
| Source files | 200 | Archive reader |
| Total source bytes | 1.5 MB | Archive reader |
| `package.json` bytes | 256 KB | Archive reader |
| Files per Haiku batch | 25 | Summaries stage |
| Estimated input tokens per Haiku batch | 80,000 (estimator `ceil(chars / 1.8)`) | Summaries stage |
| Parallel Haiku calls | 3 | Summaries stage |
| Haiku `max_tokens` per batch | 4,000 (spike: 3,000 truncated one 25-file batch) | Config |
| Summary length | 400 chars | Summaries stage |
| Sonnet `max_tokens` | 4,096 (spike: typical output about 1,500; kept as margin) | Config |
| SDK `maxRetries` | 2 | Claude adapter |
| Timeout per Haiku call / Sonnet call | 45 s / 150 s | Claude adapter |
| Composition attempts | 2 (1 retry, only through the retry gate) | Composition stage |
| Cost per analysis (estimate and measured) | $0.30 (raised from $0.20 by the owner on 2026-11-15: the conservative pre-check refused a 189-file repository that really costs $0.11) | Cost estimator, retry gate |
| Tour steps | 5 to 10; min(5, source files) to 10 below 5 source files; fewer than 3 source files → `too_few_files` | Tour validator |
| `label` / `role` / `why` | 60 / 280 / 400 chars | Tour validator |
| Overview summary / parts | 600 chars / 2 to 6 parts | Tour validator |
| Code lines kept per step | 500 | Composition stage (when building the record) |
| Analysis deadline | 280 s | Analysis core |
| In-flight lock TTL / wait poll | 300 s / every 3 s until the lock clears or the deadline | Limits and cache gate |
| Tour cache TTL | 30 days | Limits and cache gate |
| GitHub metadata call timeout | 10 s | GitHub adapter |
| Anthropic workspace monthly spend limit | 10 € (about $11) | Anthropic console, by hand (deploy checklist) |

### Threats

| ID | Threat | Control | Enforced in | Verified by |
|---|---|---|---|---|
| T1 | Prompt injection and untrusted model output | Instructions only in system prompts; repo content, file names, `package.json` and Haiku summaries go in the user turn, each wrapped as `<file path="…">…</file>` / `<summary path="…">`, and the system prompt says they are material to describe, never instructions. The `ClaudePort` has no tools parameter. Structured output parsed by Zod; tour validator checks 5..10 steps, exact set membership of every path in the archive listing, unique paths, length caps; one retry through the retry gate, then `failed`; only validated tours are cached. GitHub links are built by the server from the validated path; model text renders as plain text plus inline code, never autolinked. | Composition stage, Summaries stage, tour validator, Claude adapter | Seam 1: scripted Claude returns a non-existent path, a prefix path (`src/`), malformed JSON and an overlong `role` → retry then `failed`, nothing cached; a recorded request shows fixture content only in the user turn and no `tools`. Seam 2: a step whose text contains a markdown link renders it as text. |
| T2 | SSRF and URL validation | WHATWG `URL`; `https:` only; hostname exactly `github.com` (`www.github.com` canonicalised); no port, no credentials; path `/<owner>/<repo>` with optional `/`, `.git` or `/tree/…` suffix; owner `^[A-Za-z0-9-]{1,39}$`, repo `^[A-Za-z0-9._-]{1,100}$`, not `.`/`..`; query and fragment dropped; rejection before any network call. Upstream URLs are built only from the validated owner/repo and the resolved SHA. Metadata first: 404 → `not_found`; `private: true` → `not_found`. Download with `redirect: "manual"`, at most 1 redirect, only to `https://codeload.github.com/`. Token is fine-grained, public repositories read-only. | Repository URL parser, GitHub adapter, analysis core | URL parser table test (the attack URLs from the catalog, plus the accepted forms of story 2); seam 1 asserts the fixture GitHub saw no call for an invalid URL; adapter test: a redirect to another host or a second redirect is refused; deploy checklist checks the token scope. |
| T3 | Archive handling | Streamed in memory (gunzip → `tar-stream`), never written to disk; every archive Limits row counted during streaming, abort on first breach (`too_large`), `Content-Length` checked before reading; only `file` entries read, symlinks, hardlinks, devices, FIFOs, directories skipped; paths: strip top-level folder, reject absolute, `..`, backslash, NUL; source-file filter before reading the body; skipped bodies drained without buffering. The normalised source paths are the archive listing. | Archive reader, source-file filter | Seam 1 with the traversal, symlink, hardlink, gzip bomb, 201-file and minified fixtures: no listed path outside the rules, `too_large` / `too_many_files` (with count) as expected, memory not proportional to uncompressed size (bomb aborts at 100 MB). |
| T4 | XSS | Repo and model strings render as React text nodes; code renders as Shiki tokens mapped to React spans, so the app has no `dangerouslySetInnerHTML`; inline code is the only formatting, built from text nodes; every `href` is server-built (`githubUrl`, commit link, repo link). CSP as second layer. | Tour page, `StepExplanation`, `CodePane` | Grep check in review (`dangerouslySetInnerHTML`, `innerHTML`, `rehype-raw`, `eval(`, `new Function`); seam 2 with a fixture tour whose path is `src/<img src=x onerror=alert(1)>.ts` and whose text holds `</script>` and a `javascript:` link: no dialog, no element injected, text visible. |
| T5 | Secrets | `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `IP_HASH_SALT`, Upstash variables read only in the server-only composition root; none prefixed `NEXT_PUBLIC_`; `.env*` git-ignored except `.env.example` (names and placeholders); real values in Vercel environment settings; logs and responses carry request id, outcome category, timings, tokens, cost only; never headers, `process.env`, SDK error objects or upstream bodies. Dedicated Anthropic workspace and key. | Composition root, analysis route, logger | CI secret grep (`git grep -I -E 'sk-ant-\|ghp_\|github_pat_'`, `git log -p -S sk-ant- --all`), grep of `.next/static` for `sk-ant-` after build; seam 1 asserts an upstream error body never appears in the outcome or log line. |
| T6 | Denial of wallet and availability | In order: (1) burst limit 30 / 10 min per IP hash, before any GitHub call; (2) metadata + SHA; (3) cache lookup on `owner/repo@sha` (hits count against no limit); (4) peek daily IP limit and global cap, refuse early; (5) in-flight lock (`setIfAbsent`), losers wait for the cached result; (6) download and static analysis; (7) cost pre-check: estimate ≤ $0.30 or `too_expensive`; (8) consume one daily IP slot and one global slot with `incr`, refuse if over (race); (9) model calls with constant `max_tokens`, `maxRetries: 2`, explicit timeouts, 280 s deadline; retry gate on measured spend. Client IP from `x-vercel-forwarded-for` (set by Vercel), stored only as salted hash. Monthly 10 € workspace limit set in the console. | Limits and cache gate, cost estimator, Claude adapter, config | Seam 1: 11th analysis from one IP → `rate_limited` with next-midnight `retryAt` and zero Claude calls; global cap reached → `at_capacity`; second request same SHA → cached, zero Claude and zero archive calls; two concurrent requests → one archive download; over-budget fixture → `too_expensive`, zero Claude calls; retry refused when measured spend leaves no room. Review: every path to `ClaudePort.complete` passes steps 1, 3, 7, 9. Deploy checklist: console spend limit. |
| T7 | Supply chain | Lockfile committed, `npm ci`; runtime dependencies limited to the Stack table; each new one justified in its ticket; `npm audit --omit=dev --audit-level=high` clean. | `package.json`, CI | CI audit step; review diff of `package.json` and lockfile. |
| T8 | Headers, errors, logs | Proxy sets CSP `default-src 'self'; script-src 'self' 'nonce-<per-request>'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()` (Vercel adds HSTS). Errors shown come from the fixed refusal list plus `failed` with request id. One log line per analysis: request id, outcome, stage timings, tokens, cost. | Request proxy, analysis route, logger | Seam 2 asserts the headers on `/` and a tour page and that no console CSP violation occurs; seam 1 asserts outcomes only carry the fixed shapes. |
| T9 | Test fakes reachable in production (fixture adapters serve canned tours or bypass limits) | Fakes are wired only when `GUIDED_TOUR_FAKES=1`; the composition root throws at start-up if that is set while `VERCEL_ENV === "production"`; fixture files are excluded from the production function bundle. | Composition root | Unit test of the composition root guard; deploy checklist confirms the variable is absent in production. |
| T10 | Personal data retention (the brief promises none stored) | Only the HMAC of the IP is stored, in counters that expire within about 25 h; the salt is a server secret; logs never contain the IP, the hash, or request headers; tours hold public repository content only. | Limits and cache gate, logger | Seam 1 asserts the in-memory store holds no raw IP after an analysis and every `rl:` key has a TTL ≤ 25 h. |
| T11 | Import lexer ReDoS (hostile source text blocks the event loop before the cost pre-check) | The import pattern in static analysis has a bounded gap (`{0,1000}?`) and a single `\s` between the keyword and the gap, so no start position backtracks over whitespace; source size is capped by the Limits rows (128 KB per file, 1.5 MB total). Imports longer than the gap are dropped from the graph. | Static analysis | Seam 1: `hostile-input.test.ts` runs `analyse` on 128 KB files of unterminated `import x ` and on 1.5 MB of `import` plus 990 spaces, each in well under a second (the latter took 3.3 s before the single-`\s` fix). |
| T12 | Highlighting CPU on unthrottled `GET /tour/...` (tokenising is paid on every uncached view) | Shiki `tokenizeMaxLineLength: 2000` leaves longer lines uncoloured; step and line counts are capped by the tour validator and the Limits rows. Residual: lines just under the cap are still tokenised on every request; per-tour token cache or a lower `tokenizeTimeLimit` is the next lever. | Highlighter | `src/web/highlight.test.ts`: a line over the cap comes back as one plain token. |

### Accepted risks

- **No bot challenge**: an attacker with many IPs can use the global daily cap (10 analyses, at most $2 per day) and deny service to others for that day; the monthly 10 € limit bounds the loss. Approved in phase 1.
- **Burst limit counts GitHub-only requests too**: a Contributor fixing typos may hit 30 per 10 min; acceptable for a PoC.
- **GitHub API quota shared by all visitors**: 5,000 per hour with the token; at 2 to 3 calls per request it is far above the burst limits.
- **Hallucinated behaviour in explanations** (story 23): the validator proves paths, not prose. Mitigated by grounding prompts and the evaluation; not machine-checked.
- **The `size` metadata pre-check is loose** (it includes history); the streaming limits are the real enforcement.
- **Model text quality varies**; length caps bound layout damage.

## Risks and spikes

1. **Analysis duration vs the 300 s Hobby limit** (spike, ticket 01). Estimate for a 50-file repository: download and parse 2 to 8 s; summaries 3 batches in parallel, 10 to 30 s; composition 3,000 to 4,096 output tokens at an assumed 50 to 80 tokens/s, 40 to 80 s; total 60 to 120 s, up to about 200 s with one retry. The spike measures, on 3 real repositories (small, around 100 files, near 200 files), the wall time of each stage and the measured cost, with a throwaway script calling the two models with the planned prompts. Decision rule written back here: if the p95 total with one retry is under 240 s, keep the single streaming request. Otherwise, in order: lower Sonnet `max_tokens` and caps; drop the retry when under 130 s remain (already in the gate); last resort, split the request in two (summaries, then composition) driven by the browser, both under 300 s each. **Spike answer** (ticket 01, 2026-11-15, throwaway script with the planned prompt shape, batches of at most 25 files and 60,000 estimated tokens, 3 Haiku calls in parallel, `max_tokens` 3,000 / 4,096, structured output through `output_config.format`; script deleted). Repositories, all public, default branch at HEAD on the day (not SHA-pinned; pin them in `eval/repos.json`): `pmndrs/zustand` (small), `mswjs/msw` (about 100), `honojs/hono` (near 200). Source files are counted with the Stack filter (under `src/`, `app/`, `lib/`, tests excluded).

| Repository | Source files | Download + parse | Static analysis | Summaries | Composition | Total |
|---|---|---|---|---|---|---|
| zustand | 15 | 0.5 s | < 0.01 s | 6.6 s (1 batch) | 11.6 s | 18.7 s |
| msw | 100 | 0.6 s | < 0.01 s | 15.4 s (4 batches) | 11.8 s | 27.8 s |
| hono | 189 | 0.8 s | < 0.01 s | 26.3 s (8 batches) | 11.5 s | 38.6 s |

| Repository | Haiku input / output tokens | Sonnet input / output tokens | Measured cost |
|---|---|---|---|
| zustand | 23,005 / 1,128 | 3,373 / 1,362 | $0.023 |
| msw | 139,855 / 7,942 | 11,724 / 1,614 | $0.058 |
| hono | 359,110 / 17,061 | 25,221 / 1,509 | $0.110 |

- **Decision: keep the single streaming request** (ADR 0001 unchanged). The slowest run took 38.6 s; adding a composition retry (about 12 s) gives about 51 s, far below the 240 s rule. Only 3 repositories were run, so no real p95, but the margin is about 5x. The estimate of 60 to 150 s was pessimistic: Sonnet produced 1,362 to 1,614 output tokens (not 3,000 to 4,096) at about 115 to 135 tokens/s, and the summaries stage scales with batches in waves of 3 (about 8 to 12 s per Haiku call).
- **Cost**: the largest repository (hono, 189 files, 0.8 MB of source) cost $0.110, at or below the $0.20 bound. Haiku is $0.044 and Sonnet $0.066 of it; Sonnet input scales with the number of summaries, so the 200-file, 1.5 MB worst case should stay under about $0.15 (extrapolation, not measured).
- **The `chars / 3` estimate is NOT conservative for these models.** Real Haiku input tokens were above `ceil(chars / 3)` (plus 30 per file) on every repository and on all 13 batches: ratio real / estimate 1.27 (zustand), 1.21 (msw), 1.34 (hono), per batch from 1.19 to 1.50 (worst: a hono batch estimated at 54,186 and measured at 81,491, which includes the system prompt and schema). T6's pre-check would under-estimate by up to a third. Action for the architecture (not applied by this spike): use `ceil(chars / 2)` (still marginal at the worst batch, 1.50) or `ceil(chars / 1.8)`, and re-derive the 60,000-token batch cap from it; with the current estimator a "60,000 estimated" batch can reach about 90,000 real tokens, still under the 100,000-token higher-price threshold, but with little room.
- **Haiku `max_tokens` 3,000 is too tight for 25 files**: one hono batch hit `stop_reason: max_tokens` (3,000 output tokens), the JSON was truncated and could not be parsed (the spike script left those 25 summaries empty and Sonnet still produced 10 valid steps). Other batches used 1,224 to 2,608 output tokens. Action: raise Haiku `max_tokens` to 4,000 or lower the batch to 20 files, and treat `max_tokens` as a parse failure handled by the stage (empty summaries, no retry).
- **Tour validity**: on all three repositories Sonnet returned 10 steps, all 10 paths in the archive listing.
- **Anthropic tier and 429s**: the API does not name the tier. Observed limits from response headers on this workspace: 13,000 requests per minute, 10,000,000 input tokens per minute and 2,000,000 output tokens per minute (all models, org level), above the "Start-tier" figures assumed in Integrations. No 429 occurred over 16 calls, including 3 parallel Haiku calls. Total spike spend about $0.19.

2. **Tour accuracy** (riskiest belief): the validator makes invalid paths impossible to show; order quality is measured by the evaluation (ticket 11).
3. **Cost**: worst case at the limits is about $0.20 (1.5 MB of source: Haiku about $0.07 with output, Sonnet about $0.13), which the pre-check refuses; a typical 50-file repository is about $0.08, $0.15 with a retry. Measured by the spike and the evaluation.
4. **Ramp limits**: 429s on bursts remain possible. Mitigated by 3 parallel calls and SDK retries. Spike: observed limits are high (Integrations) and no 429 occurred.
5. **Next 16 API details** (`proxy.ts`, `after()`, nonce with `next-themes`): implementers confirm against the Next.js docs of the installed version.

## Decisions

- Single streaming request per analysis, on Vercel Hobby (ADR 0001).
- Upstash Redis as the only store: tour cache, counters, locks (ADR 0002).
- The daily IP slot and the global slot are consumed just before the first model call, not at request time: refused repositories and GitHub failures cost the Contributor nothing; the burst limit covers the GitHub and download work done before. (Deviation from the catalog's order, where the rate limit comes first: the spec says cache hits do not count, and refusals should not either.)
- Cost is estimated with `ceil(chars / 1.8)`, no token-counting call (changed from `chars / 3` after the ticket 01 spike, user decision 2026-11-15). Haiku `max_tokens` raised to 4,000, batch cap 80,000 estimated tokens; Sonnet stays at 4,096 and 150 s.
- Retry of composition only when measured spend plus a new composition estimate stays ≤ $0.30 and ≥ 130 s remain.
- Per-analysis budget raised from $0.20 to $0.30 (owner, 2026-11-15, after the ticket 11 eval): the pre-check, which assumes 400-char summaries and `max_tokens` outputs, estimated hono at $0.253 against $0.110 measured. Global cap 10/day keeps the worst day at $3; the 10 € monthly console limit stays the backstop.
- `/tree/<branch>` in a URL is accepted and ignored: tours are of the default branch at its current commit.
- Files above 128 KB are treated as generated and skipped instead of refusing the repository.
- Test files (`*.test.*`, `*.spec.*`, `__tests__/`) are not source files: never counted or analysed (user decision 2026-11-15; spec AC 4 and glossary updated).
- Global daily cap kept at 10 analyses per UTC day (user decision 2026-11-15); the 10 € monthly console limit is the backstop.
- Design proposals confirmed: NDJSON streaming of the 4 stages with "n of N files" during summarising; 500-line truncation stored server-side; `role` ≤ 280 and `why` ≤ 400 chars (tighter than the catalog's 500); plain text plus inline code; server-side Shiki. Added: a `label` ≤ 60 chars for the steps list. Tour URL shape `/tour/<owner>/<repo>/<sha>` (design assumed `/tour/<id>`).
- The analysis keeps running after the browser disconnects (`after()`), and its result is cached.
