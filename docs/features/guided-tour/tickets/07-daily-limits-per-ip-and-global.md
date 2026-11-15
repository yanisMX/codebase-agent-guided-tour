# 07: Daily limits per IP and globally, with a clear retry time

Status: in-progress
Blocked by: 04
Spec stories: 10, 31

## What to build
The analysis core limits uncached analyses to 10 per IP per UTC day and 10 in total per UTC day, and limits any request to 30 per IP per 10 minutes. The daily slots are checked before the download and consumed just before the first model call, so refused repositories and cache hits cost the Contributor nothing. A Contributor over a limit sees "You've reached today's limit" with the local time and relative time when they can try again; a cached repository still opens.

## Acceptance criteria
- [ ] The 11th uncached analysis from one IP in a UTC day is refused as `rate_limited` with `retryAt` equal to the next UTC midnight, and no model is called (AC 12, T6).
- [ ] When 10 analyses have run globally today, the next uncached one is refused as `at_capacity` with no model call (T6).
- [ ] A 31st request from one IP within 10 minutes is refused before any GitHub call (T6).
- [ ] Cache hits and refusals (not found, too many files, too expensive) do not consume a daily slot (spec limits).
- [ ] Two concurrent requests racing for the last slot: one proceeds, the other is refused before any model call (T6).
- [ ] The client IP comes only from `x-vercel-forwarded-for`; a client-sent `X-Forwarded-For` or `X-Real-IP` cannot change the key (T6).
- [ ] The store holds only the HMAC of the IP, never the raw IP; every `rl:` key has a TTL of at most 25 hours; no log line contains the IP or its hash (T10).
- [ ] Playwright: the rate-limited refusal shows the retry time in text and the field stays editable.

## Seams under test
Seam 1 (analysis core with in-memory store, fake clock, given client IPs); seam 2 for the refusal message.

## Notes
