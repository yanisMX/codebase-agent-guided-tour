/**
 * The tour a pathname points at, with the same segment shapes the route and the core accept
 * (`core/url.ts`, `core/tour.ts`). The navigation bar derives its context from this and never from
 * model text (T1, T4); anything that does not match is no tour at all.
 */
const OWNER = /^[A-Za-z0-9-]{1,39}$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
const SHA = /^[0-9a-f]{40}$/;

export type TourPath = { owner: string; repo: string; sha: string };

export function parseTourPath(pathname: string): TourPath | null {
  const match = /^\/tour\/([^/]+)\/([^/]+)\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  const [owner, repo, sha] = match.slice(1);
  return OWNER.test(owner) && REPO.test(repo) && SHA.test(sha) ? { owner, repo, sha } : null;
}
