# 01: Spike: measure analysis duration and cost on real repositories

Status: in-progress
Blocked by: None
Spec stories: 29, 8

## What to build
A time-boxed (half a day) measurement, not production code. A throwaway script calls Claude Haiku 5.5 with per-file summary batches and Claude Sonnet 5.5 with a tour composition, using the prompt shape, batch sizes and `max_tokens` from architecture.md, on 3 public TypeScript repositories (small, about 100 source files, near 200 source files). It records wall time per stage (download, static analysis, summaries, composition) and measured cost from API usage. The answer is written into architecture.md, "Risks and spikes", item 1 ("Spike answer"), and the script is deleted.

## Acceptance criteria
- [x] architecture.md holds, per repository: source file count, wall time per stage, total wall time, input and output tokens per model, measured cost in USD.
- [x] architecture.md states the decision from the rule in item 1: keep the single streaming request, or the named fallback, with the numbers that justify it (ADR 0001 is updated if the decision changes).
- [x] architecture.md states whether the measured cost of the largest repository stays at or below $0.20, and whether the `chars / 3` estimate was above the real token count on all three (T6 cost pre-check depends on it).
- [x] architecture.md notes the Anthropic tier observed and whether any 429 (rate or ramp limit) occurred.
- [x] No script or dependency from the spike remains in the repository.

## Seams under test
None (measurement only).

## Notes

- Branch: `ticket/01-spike-analysis-duration-and-cost`. Measurement only; no code, test or dependency added to the repo (script and SDK install lived in the session scratchpad, outside the repository).
- Results are in architecture.md, Risks and spikes item 1. Decision: single streaming request kept, ADR 0001 unchanged (max total 38.6 s on 189 files).
- Findings that change other parts of the architecture (follow-ups for the orchestrator, not applied here): (1) `chars / 3` under-estimates Haiku input tokens by 19 to 50 percent, so T6's cost pre-check and the 60,000-token batch cap need a larger divisor factor (`chars / 2` or `chars / 1.8`); (2) Haiku `max_tokens` 3,000 truncated one 25-file batch, raise to 4,000 or use 20 files per batch and define the truncation behaviour; (3) Sonnet output is about 1.4 to 1.6k tokens, so the Sonnet `max_tokens` 4,096 and the 150 s timeout are generous; (4) observed rate limits are higher than the Integrations section assumes.
- Candidate evaluation set (public, TypeScript): `pmndrs/zustand` (15 files), `mswjs/msw` (100), `honojs/hono` (189). Not pinned to a SHA by the spike.
