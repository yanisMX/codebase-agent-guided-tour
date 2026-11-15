import { describe, expect, it } from "vitest";
import { config } from "@/config";
import { createGitHubAdapter } from "@/adapters/github";

const SHA = "a".repeat(40);
const CODELOAD = "https://codeload.github.com/owner/repo/legacy.tar.gz/refs/heads/main";

type Call = { url: string; init: RequestInit | undefined };

/** Injected fetch: answers by exact URL and records every request (a system boundary, so mocked). */
function fakeFetch(routes: Record<string, () => Response>) {
  const calls: Call[] = [];
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const route = routes[url];
    if (!route) throw new Error(`unexpected request to ${url}`);
    return route();
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const redirect = (to: string) => () => new Response(null, { status: 302, headers: { location: to } });
const tarballApi = `https://api.github.com/repos/owner/repo/tarball/${SHA}`;
const headerOf = (c: Call, name: string) => new Headers(c.init?.headers).get(name);

describe("GitHub adapter: archive download redirect policy (T2)", () => {
  it("follows the one redirect to codeload and sends the token to the API only", async () => {
    const { fetch, calls } = fakeFetch({ [tarballApi]: redirect(CODELOAD), [CODELOAD]: () => new Response("tar", { headers: { "content-length": "3" } }) });
    const github = createGitHubAdapter({ fetch, token: "test-token", config });
    const result = await github.openArchive("owner", "repo", SHA);
    expect(result).toMatchObject({ ok: true, contentLength: 3 });
    expect(calls.map((c) => c.url)).toEqual([tarballApi, CODELOAD]);
    expect(calls.map((c) => c.init?.redirect)).toEqual(["manual", "manual"]);
    expect(headerOf(calls[0], "authorization")).toBe("Bearer test-token");
    expect(headerOf(calls[1], "authorization")).toBeNull();
  });

  it("works without a token (no Authorization header at all)", async () => {
    const { fetch, calls } = fakeFetch({ [tarballApi]: redirect(CODELOAD), [CODELOAD]: () => new Response("tar") });
    await createGitHubAdapter({ fetch, config }).openArchive("owner", "repo", SHA);
    expect(calls.every((c) => headerOf(c, "authorization") === null)).toBe(true);
  });

  it.each([
    ["another host", "https://evil.example/x.tar.gz"],
    ["a lookalike host", "https://codeload.github.com.evil.example/x"],
    ["a credentials trick", "https://codeload.github.com@evil.example/x"],
    ["plain http", "http://codeload.github.com/x"],
    ["the metadata IP", "http://169.254.169.254/latest"],
    ["a non-default port", "https://codeload.github.com:8443/x"],
  ])("refuses a redirect to %s without requesting it", async (_name, target) => {
    const { fetch, calls } = fakeFetch({ [tarballApi]: redirect(target) });
    const result = await createGitHubAdapter({ fetch, token: "test-token", config }).openArchive("owner", "repo", SHA);
    expect(result).toEqual({ ok: false, error: "upstream_error" });
    expect(calls).toHaveLength(1);
  });

  it("refuses a second redirect", async () => {
    const second = "https://codeload.github.com/elsewhere";
    const { fetch, calls } = fakeFetch({ [tarballApi]: redirect(CODELOAD), [CODELOAD]: redirect(second) });
    const result = await createGitHubAdapter({ fetch, config }).openArchive("owner", "repo", SHA);
    expect(result).toEqual({ ok: false, error: "upstream_error" });
    expect(calls.map((c) => c.url)).toEqual([tarballApi, CODELOAD]);
  });

  it("maps a 404 from the tarball endpoint to not_found", async () => {
    const { fetch } = fakeFetch({ [tarballApi]: () => new Response("{}", { status: 404 }) });
    expect(await createGitHubAdapter({ fetch, config }).openArchive("owner", "repo", SHA)).toEqual({ ok: false, error: "not_found" });
  });
});

describe("GitHub adapter: metadata calls", () => {
  const repoApi = "https://api.github.com/repos/owner/repo";

  it("reads the canonical name, privacy, size and default branch", async () => {
    const { fetch, calls } = fakeFetch({
      [repoApi]: () => Response.json({ name: "Repo", owner: { login: "Owner" }, private: false, size: 42, default_branch: "trunk" }),
    });
    const result = await createGitHubAdapter({ fetch, token: "test-token", config }).getRepository("owner", "repo");
    expect(result).toEqual({ ok: true, owner: "Owner", name: "Repo", private: false, sizeKb: 42, defaultBranch: "trunk" });
    expect(headerOf(calls[0], "authorization")).toBe("Bearer test-token");
  });

  it("maps 404 to not_found and any other failure, or a malformed body, to upstream_error without surfacing the body", async () => {
    for (const [response, expected] of [
      [new Response("secret upstream text", { status: 404 }), "not_found"],
      [new Response("secret upstream text", { status: 403 }), "upstream_error"],
      [new Response("secret upstream text", { status: 500 }), "upstream_error"],
      [Response.json({ unexpected: true }), "upstream_error"],
    ] as const) {
      const { fetch } = fakeFetch({ [repoApi]: () => response });
      expect(await createGitHubAdapter({ fetch, config }).getRepository("owner", "repo")).toEqual({ ok: false, error: expected });
    }
  });

  it("maps a network failure or timeout to upstream_error", async () => {
    const fetch = (async () => {
      throw new Error("connect ECONNRESET 10.0.0.1");
    }) as typeof globalThis.fetch;
    expect(await createGitHubAdapter({ fetch, config }).getRepository("owner", "repo")).toEqual({ ok: false, error: "upstream_error" });
  });

  it("resolves the default branch to a 40-hex sha and rejects anything else", async () => {
    const url = "https://api.github.com/repos/owner/repo/commits/main";
    const ok = fakeFetch({ [url]: () => new Response(`${SHA}\n`) });
    expect(await createGitHubAdapter({ fetch: ok.fetch, config }).resolveCommit("owner", "repo", "main")).toEqual({ ok: true, sha: SHA });
    expect(headerOf(ok.calls[0], "accept")).toBe("application/vnd.github.sha");
    const bad = fakeFetch({ [url]: () => new Response("<html>not a sha</html>") });
    expect(await createGitHubAdapter({ fetch: bad.fetch, config }).resolveCommit("owner", "repo", "main")).toEqual({ ok: false, error: "upstream_error" });
  });

  it("URI-encodes a branch name with slashes in the commit URL", async () => {
    const { fetch, calls } = fakeFetch({ "https://api.github.com/repos/owner/repo/commits/release%2F1": () => new Response(SHA) });
    await createGitHubAdapter({ fetch, config }).resolveCommit("owner", "repo", "release/1");
    expect(calls).toHaveLength(1);
  });
});
