import type { GitHubPort } from "@/core/types";

/**
 * Fixture GitHub adapter (tests and e2e only). Records every call so tests can assert
 * that a refused URL caused no network access. Fixture archives arrive with ticket 03.
 */
export function createFixtureGitHub(): GitHubPort & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async getRepository(owner, repo) {
      calls.push(`getRepository ${owner}/${repo}`);
      return { ok: false, error: "not_found" };
    },
    async resolveCommit(owner, repo, branch) {
      calls.push(`resolveCommit ${owner}/${repo}@${branch}`);
      return { ok: false, error: "not_found" };
    },
    async openArchive(owner, repo, sha) {
      calls.push(`openArchive ${owner}/${repo}@${sha}`);
      return { ok: false, error: "not_found" };
    },
  };
}

/** Claude stand-in for ticket 02: no model is reachable yet; later tickets add the scripted Claude. */
export function createUnreachableClaude() {
  return {
    async complete() {
      return { ok: false as const, error: "upstream" as const };
    },
  };
}
