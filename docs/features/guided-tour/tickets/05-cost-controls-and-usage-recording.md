# 05: Cost controls and usage recording

Status: ready
Blocked by: 04
Spec stories: 29, 30, 33

## What to build
Before any model call, the analysis core estimates the cost of the planned requests (Haiku batches plus one composition) from the source size and the prices in config, and refuses an analysis above $0.20 with the "We can't analyse this one within our budget" message. Every model call has a constant `max_tokens`, explicit timeouts and a bounded SDK retry count; the whole analysis respects the 280 s deadline; the composition retry only runs when measured spend plus a new composition estimate stays at or below $0.20 and at least 130 s remain. Each analysis records its token usage and measured cost in the tour record and in one log line.

## Acceptance criteria
- [ ] A fixture whose estimate exceeds $0.20 is refused as `too_expensive` and the scripted Claude records zero calls (AC 13, T6).
- [ ] The estimate uses `ceil(chars / 1.8)` tokens per input, `max_tokens` for every output, and the per-model prices from config; a fixture with known sizes produces the expected estimate, computed by hand in the test (T6).
- [ ] Haiku `max_tokens` is 4,000 per batch and Sonnet's is 4,096, never derived from input; the SDK client is created with `maxRetries: 2` and the per-call timeouts from config (T6).
- [ ] When the first composition is invalid and measured spend leaves no room for another, the outcome is `failed` without a second Sonnet call (T6).
- [ ] When the deadline leaves less than 130 s, the retry is skipped; when the 280 s deadline is reached the outcome is `failed` (fake clock) (T6).
- [ ] The tour record and the single log line of each analysis hold input and output tokens per model, composition attempts, cost in USD and duration; the log line holds no header, IP, environment value or upstream body (AC 13, T5, T8).

## Seams under test
Seam 1 (analysis core with scripted Claude reporting usage, fake clock).

## Notes
