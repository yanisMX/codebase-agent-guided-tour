import { describe, expect, it } from "vitest";
import { highlight } from "@/web/highlight";

describe("highlight (T12)", () => {
  it("does not tokenize a very long line: it comes back as one plain token", async () => {
    const line = "const a = 1; ".repeat(10_000); // 130,000 characters on one line
    const [tokens] = await highlight(line, "src/a.ts");
    expect(tokens).toHaveLength(1);
    expect(tokens[0].text).toBe(line);
  });

  it("still colours an ordinary line", async () => {
    const [tokens] = await highlight("const a = 1;", "src/a.ts");
    expect(tokens.length).toBeGreaterThan(1);
  });
});
