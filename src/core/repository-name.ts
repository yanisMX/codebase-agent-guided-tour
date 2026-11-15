/**
 * The one definition of a valid GitHub owner and repository name (T2, T4). No imports, so the
 * browser bundle can use it without pulling in the server config.
 */
const OWNER = /^[A-Za-z0-9-]{1,39}$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;

export function isValidRepositoryName(owner: string, repo: string): boolean {
  return OWNER.test(owner) && REPO.test(repo) && repo !== "." && repo !== "..";
}
