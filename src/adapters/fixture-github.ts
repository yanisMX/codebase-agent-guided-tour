import type { GitHubPort } from "@/core/types";

/**
 * Fixture GitHub adapter (tests and e2e only; the composition root loads it with a dynamic import,
 * T9). Records every call so tests can assert that a refused URL caused no network access.
 */

export type FixtureRepo = {
  /** Canonical spelling returned by GitHub; defaults to the key. */
  owner?: string;
  name?: string;
  private?: boolean;
  sizeKb?: number;
  defaultBranch?: string;
  sha?: string;
  /** Every commit resolution returns a new SHA, so repeated e2e runs of one repository never share a cache entry or a lock. */
  freshShaPerResolve?: boolean;
  /** Tarball bytes (a `.tar.gz`). */
  archive?: () => Promise<Buffer> | Buffer;
  /** Overrides the length announced for the archive; `null` announces none. */
  contentLength?: number | null;
  /** Make a GitHub call fail the way an outage does. */
  failAt?: "getRepository" | "resolveCommit" | "openArchive";
  /** With `failAt`: fail only the first n times that call is made, then behave (a flaky outage). */
  failTimes?: number;
  /** Called once per opened archive with the number of bytes the consumer has pulled so far. */
  chunkBytes?: number;
};

export type FixtureGitHub = GitHubPort & { calls: string[]; bytesServed: () => number };

const DEFAULT_SHA = "0123456789abcdef0123456789abcdef01234567";

export function createFixtureGitHub(repos: Record<string, FixtureRepo> = {}): FixtureGitHub {
  const calls: string[] = [];
  let served = 0;
  let resolved = 0;
  const failures = new Map<string, number>();
  const fails = (key: string, r: FixtureRepo, at: NonNullable<FixtureRepo["failAt"]>) => {
    if (r.failAt !== at) return false;
    if (r.failTimes === undefined) return true;
    const seen = failures.get(key) ?? 0;
    failures.set(key, seen + 1);
    return seen < r.failTimes;
  };
  const find = (owner: string, repo: string) => repos[`${owner}/${repo}`.toLowerCase()];
  return {
    calls,
    bytesServed: () => served,
    async getRepository(owner, repo) {
      calls.push(`getRepository ${owner}/${repo}`);
      const r = find(owner, repo);
      if (!r) return { ok: false, error: "not_found" };
      if (fails(`${owner}/${repo}`, r, "getRepository")) return { ok: false, error: "upstream_error" };
      return {
        ok: true,
        owner: r.owner ?? owner,
        name: r.name ?? repo,
        private: r.private ?? false,
        sizeKb: r.sizeKb ?? 100,
        defaultBranch: r.defaultBranch ?? "main",
      };
    },
    async resolveCommit(owner, repo, branch) {
      calls.push(`resolveCommit ${owner}/${repo}@${branch}`);
      const r = find(owner, repo);
      if (!r) return { ok: false, error: "not_found" };
      if (fails(`${owner}/${repo}`, r, "resolveCommit")) return { ok: false, error: "upstream_error" };
      if (r.freshShaPerResolve) return { ok: true, sha: (++resolved).toString(16).padStart(40, "0") };
      return { ok: true, sha: r.sha ?? DEFAULT_SHA };
    },
    async openArchive(owner, repo, sha) {
      calls.push(`openArchive ${owner}/${repo}@${sha}`);
      const r = find(owner, repo);
      if (!r?.archive) return { ok: false, error: "not_found" };
      if (fails(`${owner}/${repo}`, r, "openArchive")) return { ok: false, error: "upstream_error" };
      const bytes = await r.archive();
      const size = r.chunkBytes ?? 16 * 1024;
      let offset = 0;
      // highWaterMark 0: pull only on demand, so bytesServed reflects what the reader consumed.
      const body = new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            if (offset >= bytes.byteLength) return controller.close();
            const chunk = bytes.subarray(offset, offset + size);
            offset += chunk.byteLength;
            served += chunk.byteLength;
            controller.enqueue(new Uint8Array(chunk));
          },
        },
        { highWaterMark: 0 },
      );
      const contentLength = r.contentLength === undefined ? bytes.byteLength : (r.contentLength ?? undefined);
      return { ok: true, ...(contentLength !== undefined ? { contentLength } : {}), body };
    },
  };
}

/** Claude stand-in until the scripted Claude exists: no model is reachable. */
export function createUnreachableClaude() {
  return {
    async complete() {
      return { ok: false as const, error: "upstream" as const };
    },
  };
}
