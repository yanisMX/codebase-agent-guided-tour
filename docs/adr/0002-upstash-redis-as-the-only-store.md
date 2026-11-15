# Upstash Redis is the only store: tour cache, rate-limit counters, in-flight locks

Status: proposed

Guided tours (one JSON document of at most about 1.3 MB per repository and commit, TTL 30 days), the per-IP and global daily counters, the burst counter and the in-flight lock all live in one Upstash Redis database on the free tier, behind a five-method key-value port. Counters and locks must be shared across serverless instances, so a shared store was needed anyway; putting tours in the same store avoids a second service (Postgres, Blob) for what is a key-to-document lookup. The trade-off is that tours are evictable cache, not durable data: a shared link to an expired tour shows "not found" and offers a new analysis, which is acceptable while there are no accounts.

## Consequences

- The free tier (256 MB, 500K commands/month, 10 MB per request) bounds the number of cached tours to a few hundred; the 30-day TTL keeps it there.
- Durable tours (accounts, history) will need a real database; the port lets the core keep its logic.
