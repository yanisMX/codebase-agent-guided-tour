import { describe, expect, it } from "vitest";
import { parseTourPath } from "@/web/tour-path";

const SHA = "0123456789abcdef0123456789abcdef01234567";

describe("parseTourPath", () => {
  it("returns the segments of a well-formed tour path, with or without a trailing slash", () => {
    expect(parseTourPath(`/tour/pmndrs/zustand/${SHA}`)).toEqual({ owner: "pmndrs", repo: "zustand", sha: SHA });
    expect(parseTourPath(`/tour/a/b.js/${SHA}/`)).toEqual({ owner: "a", repo: "b.js", sha: SHA });
  });

  it.each([
    ["dot repo", `/tour/o/./${SHA}`],
    ["dot-dot repo", `/tour/o/../${SHA}`],
    ["encoded space", `/tour/o/not%20a%20repo/${SHA}`],
    ["encoded slash", `/tour/o/a%2Fb/${SHA}`],
    ["underscore owner", `/tour/a_b/r/${SHA}`],
    ["owner too long", `/tour/${"a".repeat(40)}/r/${SHA}`],
    ["repo too long", `/tour/o/${"r".repeat(101)}/${SHA}`],
    ["uppercase sha", `/tour/o/r/${SHA.toUpperCase()}`],
    ["short sha", `/tour/o/r/${SHA.slice(0, 39)}`],
    ["extra segment", `/tour/o/r/${SHA}/x`],
    ["missing segment", `/tour/o/${SHA}`],
    ["markup", `/tour/<script>/r/${SHA}`],
    ["query in segment", `/tour/o/r/${SHA}?x=1`],
    ["not a tour", `/other/o/r/${SHA}`],
    ["empty", ""],
  ])("rejects %s", (_name, path) => {
    expect(parseTourPath(path)).toBeNull();
  });
});
