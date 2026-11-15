import { describe, expect, it } from "vitest";
import { parseRepositoryUrl } from "@/core/url";

describe("parseRepositoryUrl (table test, allowed by architecture.md)", () => {
  it.each([
    ["https://github.com/owner/repo", "owner", "repo"],
    ["https://github.com/owner/repo.git", "owner", "repo"],
    ["https://github.com/owner/repo/", "owner", "repo"],
    ["https://github.com/owner/repo/tree/main", "owner", "repo"],
    ["https://github.com/owner/repo/tree/release/1.x", "owner", "repo"],
    ["https://www.github.com/owner/repo", "owner", "repo"],
    ["HTTPS://GitHub.com/Owner/Repo?tab=readme#top", "Owner", "Repo"],
    ["https://github.com/vercel/next.js", "vercel", "next.js"],
    ["https://github.com/o/a..b", "o", "a..b"],
  ])("%s -> %s/%s", (url, owner, repo) => {
    expect(parseRepositoryUrl(url)).toEqual({ ok: true, owner, repo });
  });

  it("refuses repo names made only of dots", () => {
    expect(parseRepositoryUrl("https://github.com/owner/.git")).toEqual({ ok: false });
    expect(parseRepositoryUrl("https://github.com/owner/.")).toEqual({ ok: false });
  });

  it("refuses double slashes and bare /tree", () => {
    expect(parseRepositoryUrl("https://github.com/owner//repo")).toEqual({ ok: false });
    expect(parseRepositoryUrl("https://github.com/owner/repo/tree")).toEqual({ ok: false });
  });

  it("refuses a URL of exactly 301 chars and accepts one of 300", () => {
    const base = "https://github.com/owner/repo/tree/";
    expect(parseRepositoryUrl(base + "b".repeat(300 - base.length)).ok).toBe(true);
    expect(parseRepositoryUrl(base + "b".repeat(301 - base.length)).ok).toBe(false);
  });
});
