# 01: Spike: measure analysis duration and cost on real repositories

Status: ready
Blocked by: None
Spec stories: 29, 8

## What to build
A time-boxed (half a day) measurement, not production code. A throwaway script calls Claude Haiku 5.5 with per-file summary batches and Claude Sonnet 5.5 with a tour composition, using the prompt shape, batch sizes and `max_tokens` from architecture.md, on 3 public TypeScript repositories (small, about 100 source files, near 200 source files). It records wall time per stage (download, static analysis, summaries, composition) and measured cost from API usage. The answer is written into architecture.md, "Risks and spikes", item 1 ("Spike answer"), and the script is deleted.

## Acceptance criteria
- [ ] architecture.md holds, per repository: source file count, wall time per stage, total wall time, input and output tokens per model, measured cost in USD.
- [ ] architecture.md states the decision from the rule in item 1: keep the single streaming request, or the named fallback, with the numbers that justify it (ADR 0001 is updated if the decision changes).
- [ ] architecture.md states whether the measured cost of the largest repository stays at or below $0.20, and whether the `chars / 3` estimate was above the real token count on all three (T6 cost pre-check depends on it).
- [ ] architecture.md notes the Anthropic tier observed and whether any 429 (rate or ramp limit) occurred.
- [ ] No script or dependency from the spike remains in the repository.

## Seams under test
None (measurement only).

## Notes
