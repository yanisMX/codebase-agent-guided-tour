import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** T4 grep check: nothing in src/ can inject raw HTML or evaluate strings. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

describe("T4: no raw HTML sink in the codebase", () => {
  it("has no dangerouslySetInnerHTML, innerHTML, rehype-raw, eval( or new Function", () => {
    const hits = sources(join(process.cwd(), "src")).filter((file) =>
      /dangerouslySetInnerHTML|\.innerHTML|rehype-raw|\beval\(|new Function/.test(readFileSync(file, "utf8")),
    );
    expect(hits).toEqual([]);
  });
});
