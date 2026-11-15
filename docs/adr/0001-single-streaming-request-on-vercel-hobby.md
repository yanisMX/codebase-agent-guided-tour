# One analysis runs inside one streaming request on Vercel Hobby

Status: proposed

An uncached analysis (download, static analysis, Haiku summaries, Sonnet composition) runs inside the single `POST /api/analyses` request that started it, on a Vercel Hobby function with `maxDuration = 300`, and streams its progress stages to the browser as NDJSON. We chose this over a job queue with polling (Vercel Workflows, a queue plus a worker) because the estimated analysis time (60 to 150 s, measured by the spike) fits the 300 s Hobby limit, the deadline is 2 days, and a queue adds a second runtime, job state and a polling API. The analysis is detached from the response with `after()` so a closed tab does not waste a paid analysis, and its result is cached.

## Consequences

- An analysis can never exceed 300 s: the core enforces a 280 s deadline and the composition retry only runs with 130 s left.
- If the spike measures p95 above 240 s, the fallback is to split the work into two browser-driven requests (summaries, then composition), not to add a queue.
- Moving to Pro (800 s) or to a queue later changes the route and the browser client, not the analysis core.
