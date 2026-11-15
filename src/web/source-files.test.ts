import { describe, expect, it } from "vitest";
import { sourceFiles } from "@/web/source-files";

describe("sourceFiles (refusal copy)", () => {
  it("is singular for exactly one file", () => {
    expect(sourceFiles(1, "x")).toBe("1 source file");
  });

  it.each([
    [0, "0 source files"],
    [2, "2 source files"],
    [201, "201 source files"],
  ])("is plural for %i", (count, expected) => {
    expect(sourceFiles(count, "x")).toBe(expected);
  });

  it("uses the fallback wording when the count is not a number", () => {
    expect(sourceFiles(undefined, "more than 200")).toBe("more than 200 source files");
    expect(sourceFiles("12", "fewer than 3")).toBe("fewer than 3 source files");
  });
});
