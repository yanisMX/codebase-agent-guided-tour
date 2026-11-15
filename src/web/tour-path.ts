import { isValidRepositoryName } from "@/core/repository-name";

/**
 * The tour a pathname points at, with the same segment shapes the route and the core accept
 * (`core/url.ts`, `core/tour.ts`). The navigation bar derives its context from this and never from
 * model text (T1, T4); anything that does not match is no tour at all.
 */
const SHA = /^[0-9a-f]{40}$/;

export type TourPath = { owner: string; repo: string; sha: string };

export function parseTourPath(pathname: string): TourPath | null {
  const match = /^\/tour\/([^/]+)\/([^/]+)\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  const [owner, repo, sha] = match.slice(1);
  return isValidRepositoryName(owner, repo) && SHA.test(sha) ? { owner, repo, sha } : null;
}
