import type { AnalysisConfig } from "@/config";
import type { GitHubPort } from "@/core/types";

/**
 * Production GitHub adapter (T2, T5). Every URL is built here from the owner, repo and SHA the core
 * validated. `Authorization` goes to api.github.com only. The token is optional: without it GitHub
 * allows 60 requests per hour per egress IP, which is enough to run locally.
 */

const API = "https://api.github.com";
const CODELOAD_ORIGIN = "https://codeload.github.com";
const SHA = /^[0-9a-f]{40}$/;

type Deps = { fetch: typeof globalThis.fetch; token?: string; config: AnalysisConfig };

function isCodeloadUrl(location: string): boolean {
  let url: URL;
  try {
    url = new URL(location);
  } catch {
    return false;
  }
  return url.origin === CODELOAD_ORIGIN && url.username === "" && url.password === "";
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function createGitHubAdapter({ fetch, token, config }: Deps): GitHubPort {
  const apiHeaders = (accept: string): Record<string, string> => ({
    Accept: accept,
    "User-Agent": "guided-tour",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });
  const enc = encodeURIComponent;

  /** One metadata call with the 10 s timeout. Never throws; the body is read only on success. */
  async function api(path: string, accept: string): Promise<{ ok: true; response: Response } | { ok: false; error: "not_found" | "upstream_error" }> {
    try {
      const response = await fetch(`${API}${path}`, {
        headers: apiHeaders(accept),
        signal: AbortSignal.timeout(config.limits.githubMetadataTimeoutMs),
        cache: "no-store",
      });
      if (response.status === 404 || response.status === 410 || response.status === 451) {
        await response.body?.cancel().catch(() => {});
        return { ok: false, error: "not_found" };
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        return { ok: false, error: "upstream_error" };
      }
      return { ok: true, response };
    } catch {
      return { ok: false, error: "upstream_error" };
    }
  }

  return {
    async getRepository(owner, repo) {
      const result = await api(`/repos/${enc(owner)}/${enc(repo)}`, "application/vnd.github+json");
      if (!result.ok) return result;
      try {
        const body: unknown = await result.response.json();
        if (
          isRecord(body) &&
          typeof body.name === "string" &&
          isRecord(body.owner) &&
          typeof body.owner.login === "string" &&
          typeof body.private === "boolean" &&
          typeof body.size === "number" &&
          typeof body.default_branch === "string"
        ) {
          return { ok: true, owner: body.owner.login, name: body.name, private: body.private, sizeKb: body.size, defaultBranch: body.default_branch };
        }
      } catch {
        // fall through
      }
      return { ok: false, error: "upstream_error" };
    },

    async resolveCommit(owner, repo, branch) {
      const result = await api(`/repos/${enc(owner)}/${enc(repo)}/commits/${enc(branch)}`, "application/vnd.github.sha");
      if (!result.ok) return result.error === "not_found" ? result : { ok: false, error: "upstream_error" };
      try {
        const sha = (await result.response.text()).trim();
        if (SHA.test(sha)) return { ok: true, sha };
      } catch {
        // fall through
      }
      return { ok: false, error: "upstream_error" };
    },

    async openArchive(owner, repo, sha) {
      if (!SHA.test(sha)) return { ok: false, error: "upstream_error" };
      try {
        // 1. api.github.com answers with a redirect; the header phase is bounded by the metadata timeout.
        const first = await fetch(`${API}/repos/${enc(owner)}/${enc(repo)}/tarball/${sha}`, {
          headers: apiHeaders("application/vnd.github+json"),
          redirect: "manual",
          signal: AbortSignal.timeout(config.limits.githubMetadataTimeoutMs),
          cache: "no-store",
        });
        await first.body?.cancel().catch(() => {});
        if (first.status === 404) return { ok: false, error: "not_found" };
        const location = first.headers.get("location");
        if (first.status < 300 || first.status >= 400 || !location || !isCodeloadUrl(location)) return { ok: false, error: "upstream_error" };

        // 2. The single allowed redirect, to codeload, with no credentials. A second redirect is refused.
        const download = await fetch(location, {
          headers: { "User-Agent": "guided-tour" },
          redirect: "manual",
          signal: AbortSignal.timeout(config.limits.githubMetadataTimeoutMs),
          cache: "no-store",
        });
        if (!download.ok || !download.body) {
          await download.body?.cancel().catch(() => {});
          return { ok: false, error: download.status === 404 ? "not_found" : "upstream_error" };
        }
        const length = Number(download.headers.get("content-length"));
        return { ok: true, ...(download.headers.has("content-length") && Number.isFinite(length) ? { contentLength: length } : {}), body: download.body };
      } catch {
        return { ok: false, error: "upstream_error" };
      }
    },
  };
}
