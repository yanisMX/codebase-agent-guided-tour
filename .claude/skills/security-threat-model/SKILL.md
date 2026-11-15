---
name: security-threat-model
description: Threat catalog (T1 to T8), threat-model format and blocking rubric for the codebase navigator, a public web app that feeds untrusted GitHub repositories to the Claude API. Use when writing the threat model in architecture.md, reviewing a diff or the whole app for security, or choosing a security control or limit.
---

# Security threat model

Every byte from the Contributor, from GitHub, or from the model is **untrusted**. The server holds two secrets and a spend budget. The threat model names each **trust boundary** those bytes cross, the control that stops them there, and the test that proves the control holds.

The IDs T1 to T8 are shared keys: rows in architecture.md, ticket acceptance criteria and review findings all cite them.

## Threat model format

The architect writes this as the `## Threat model` section of `architecture.md`:

```markdown
## Threat model

### Assets
Anthropic API key, GitHub token, spend budget, availability, the Contributor's browser.

### Trust boundaries and entry points
Mermaid flowchart: browser → app server → api.github.com / codeload.github.com → archive
→ Claude API → app server → browser. Then one line per entry point (route handler or
server action): its inputs, who can call it.

### Limits
| Limit | Value | Enforced in |
One row per numeric limit. The code reads every limit from one config module.

### Threats
| ID | Threat | Control | Enforced in | Verified by |
One row per catalog ID T1 to T8, or "n/a: <reason>"; T9 and up for threats this feature adds.

### Accepted risks
What stays open, and why that is acceptable for this PoC.
```

Done when: every catalog ID has a row or an `n/a` with a reason, every control names the module that enforces it and the test or check that verifies it, and every limit has a value.

## Threat catalog

Each entry gives the attack, the controls the design must have, and the review checks that find a broken control in code. Values in **bold** are recommended defaults; the Limits table in architecture.md overrides them.

### T1. Prompt injection and untrusted model output

Attack: a README, comment, string literal or file name tells the model to "ignore previous instructions", to list `/etc/passwd` as a tour step, or to send the Contributor to a phishing link. The output then carries attacker text, invented paths, or links.

Controls:
- Instructions live only in the system prompt. Repo content goes in the user turn as data, each file wrapped in a delimiter that carries its path (`<file path="src/index.ts">…</file>`), and the system prompt says file content is material to describe, never instructions to follow.
- The model call has no tools and no network access: injection can change text, never trigger an action.
- Output is structured (structured outputs with a JSON schema; forced `tool_choice` is rejected by current Claude models) and parsed by a schema validator: 5 to 10 tour steps; each `path` is an exact member of the archive listing sent to the model (T3); `role` and `why` are plain text capped at **500 chars**. A failed parse is a failed analysis: at most **1** retry, then a generic error. Only validated output is cached.
- The link on a tour step is built by the server from the validated path (`https://github.com/<owner>/<repo>/blob/<sha>/<path>`). Model text renders as plain text, never autolinked.

Review checks: read the prompt builder and the output parser. Blocking: repo content in the system prompt, `tools` passed to the Messages call, model output used before validation, a path check by substring or prefix instead of set membership, a URL or HTML taken from model text reaching the page.

### T2. SSRF and URL validation

Attack: `http://169.254.169.254/`, `https://github.com.evil.example/a/b`, `https://x@evil.example/github.com/a/b`, a path with `..`, a download that redirects elsewhere, or a private repo the server's token can read.

Controls:
- Parse with the WHATWG `URL`; require `https:`, hostname exactly `github.com` (`www.github.com` canonicalised to it), no port, no username or password, path `/<owner>/<repo>` with an optional trailing `/` or `.git`. Owner matches `^[A-Za-z0-9-]{1,39}$`, repo `^[A-Za-z0-9._-]{1,100}$` and is not `.` or `..`. Query and fragment are dropped. Everything else is rejected before any network call.
- The server never fetches the Contributor's string. It builds every upstream URL itself from the validated owner and repo.
- A metadata call (`https://api.github.com/repos/<owner>/<repo>`) comes first: refuse when `private` is true or `size` exceeds the download limit; resolve the default branch to a commit SHA. The cache key is lowercase `owner/repo@sha`.
- The archive download sets `redirect: "manual"` (`fetch` follows redirects by default) and follows at most **1** redirect, only to `https://codeload.github.com/`.
- The GitHub token is fine-grained with read access to public repositories only, or absent: it can never read the owner's private repos.

Review checks: every `fetch` or HTTP client call on the request path. Blocking: a URL containing input that skipped the validator, a host check by `includes`, `endsWith("github.com")` or an unanchored regex, default redirect handling on the download, a token able to read private repos.

### T3. Archive handling

Attack: a gzip bomb (small download, gigabytes out), a tarball with a million entries, an entry named `../../x` or `/abs`, a symlink `src/a.ts -> /proc/self/environ`, a hardlink, one huge minified file under `src/`.

Controls:
- Stream the tarball in memory (gunzip → tar parser); nothing is extracted to disk. If disk is unavoidable: a fresh temp directory, every resolved path checked to stay inside it, deleted after the analysis.
- Limits are counted during streaming and abort on the first breach: compressed bytes **25 MB** (checked on `Content-Length` before reading and counted while reading), uncompressed bytes **100 MB**, entries walked **20,000**, bytes per source file **256 KB**, source files **200**, wall-clock **20 s**.
- Only regular-file entries are read; symlinks, hardlinks, devices, FIFOs and directories are skipped.
- Each entry path is normalised: strip the top-level `<owner>-<repo>-<sha>/` folder; reject absolute paths, `..` segments, backslashes and NUL; then apply the source-file filter (allowed extensions, inside the agreed root such as `src/`, outside `node_modules`, `dist`, `build`, lockfiles, `*.min.js` and generated files) before reading the body. Skipped entries are drained without buffering.
- The normalised source-file paths form the **archive listing**: the one set T1 validates tour steps against.

Review checks: Blocking: counters checked only after extraction or only on `Content-Length`, `arrayBuffer()` on the whole download before a size check, the entry type unchecked, a path joined to a directory without a containment check, a zip library that extracts to disk.

### T4. XSS

Attack: a file name like `<img src=x onerror=alert(1)>.ts`, code containing `</script>`, model output with a markdown link to `javascript:alert(1)` or raw HTML.

Controls:
- Repo and model strings render as React text nodes, which escape them. `dangerouslySetInnerHTML` takes only the output of a highlighter that escapes its input (for example Shiki), never a repo or model string.
- Model output is shown as plain text. If markdown rendering is ever added: no raw HTML (no `rehype-raw`), links limited to `https:` with `rel="noopener noreferrer nofollow"`.
- Every `href` is server-built (T1). CSP (T8) is the second layer.

Review checks: grep `dangerouslySetInnerHTML`, `innerHTML`, `rehype-raw`, `eval(`, `new Function`, and `href=` fed from repo or model data. Blocking: any of them on repo or model data.

### T5. Secrets

Attack: the Anthropic key or GitHub token reaches a client bundle, a log line, an error response, or git history.

Controls:
- `ANTHROPIC_API_KEY` and `GITHUB_TOKEN` are read only in server code (route handlers, server actions, modules that `import "server-only"`), never prefixed `NEXT_PUBLIC_`, never passed as props to a client component.
- `.env*` is git-ignored except `.env.example`, which holds names and placeholder values. Real values live in the hosting platform's environment settings.
- Logs and error responses carry a status, a request id and an error category; never headers, `process.env`, an SDK request object or a raw upstream error body.
- The app has its own Anthropic workspace and key, so a leak is revocable and capped (T6).

Review checks: grep `NEXT_PUBLIC_`, `process.env` in files marked `"use client"`, logging calls that print error, request or header objects; run `git grep -I -E 'sk-ant-|ghp_|github_pat_'` and `git log -p -S sk-ant- --all`; when `.next/` exists, grep `.next/static` for `sk-ant-`. Blocking: any secret in tracked files, history, logs, responses or client bundles.

### T6. Denial of wallet and availability

Attack: a script runs analyses from many IPs, picks many distinct repos to miss the cache, fires concurrent requests for one repo, submits one enormous repo, or holds functions open on a slow upstream.

Controls, in the order a request meets them:
1. Per-IP daily rate limit, **10 analyses per IP per day**, on a shared store: serverless instances share no memory, so an in-process counter limits nothing. The key is the client IP the hosting platform sets, never the raw first `X-Forwarded-For` value, stored as a salted hash with a 24 h TTL (no stored personal data).
2. Global daily cap of analyses (daily budget divided by the per-analysis budget): the backstop when IPs are cheap.
3. Cache lookup on `owner/repo@sha` before any download or model call.
4. In-flight dedup: concurrent requests for one cache key share one analysis.
5. Cost pre-check: count input tokens (Anthropic's token-counting endpoint, or a conservative `chars / 3` estimate), compute `input_tokens × input price + max_tokens × output price` from the chosen model's prices held in config, and refuse above **$0.20** before the model call.
6. `max_tokens` is a constant on every call; the SDK's `maxRetries` and `timeout` are set explicitly (the SDK retries on its own by default); the whole request finishes inside the platform's function time limit.
7. A hard monthly spend limit on the Anthropic workspace, set by hand in the Anthropic console and listed in the deploy checklist.

Review checks: trace every path to the Messages call. Blocking: a path that skips 1, 3, 5 or 6; an in-memory rate-limit map; an IP read from a client-controlled header; `max_tokens` missing or derived from input; retries left at the SDK default inside a loop.

### T7. Supply chain

Controls:
- The lockfile is committed and installs use `npm ci`. Runtime dependencies stay few; standard APIs (`URL`, `fetch`, `node:zlib`) win over a package for small jobs.
- Each new dependency is justified in the change: maintained, widely used, name not a near-miss of a popular package, no unexpected install scripts.
- `npm audit --omit=dev --audit-level=high` is clean.

Review checks: diff `package.json` and the lockfile; run the audit. Blocking: a high or critical advisory in a runtime dependency, an unjustified dependency with install scripts. Non-blocking: moderate advisories, dev-only advisories.

### T8. Headers, errors, logs

Controls:
- Every response carries: CSP `default-src 'self'; script-src 'self' 'nonce-<per-request>'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy` turning off unused features, and HSTS when the platform does not add it.
- Errors shown to the Contributor come from a fixed list (invalid URL, repo not found or private, repo too large, analysis too expensive, rate limited, analysis failed), each with a request id. Upstream messages, stack traces and server paths stay server-side.
- Logs hold the request id, outcome category, timings, token counts and cost.

Review checks: every error branch of every entry point. Blocking: an upstream or exception message returned to the client (`{ error: err.message }`). Non-blocking: a missing or loose header.

## Blocking rubric

A security finding is **blocking** when an attacker-reachable path breaks a control: a secret exposed, a request to a host outside the allowlist, a read or write outside the archive listing, script running in the page, a model call that skips a cost control, unvalidated model output reaching the page or the cache, a high or critical advisory in a runtime dependency, or a control the threat model claims that the code lacks.

It is **non-blocking** when it is defense in depth (headers, CSP tightening), a control without its verifying test, or a moderate or dev-only advisory.

Every finding states: threat ID, `path:line`, the attack in one line (input → effect), and the fix.
