import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { config } from "@/config";
import { readArchive } from "@/core/archive";
import { buildTarball, entry, PACKAGE_JSON, TOP, validEntries } from "../../test/fixtures/archives";

/**
 * Narrow internal test of the archive reader (T3): the listing and the contents read are not visible
 * through `analyse` until the tour exists (ticket 04), and the cases are pure and many.
 */

async function read(entries: Parameters<typeof buildTarball>[0]) {
  const bytes = await buildTarball(entries);
  return readArchive({ contentLength: bytes.byteLength, body: new Blob([new Uint8Array(bytes)]).stream() }, config.limits);
}

describe("archive reader", () => {
  it("returns the normalised source paths, their contents and package.json, and nothing else", async () => {
    const result = await read(validEntries());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect([...result.listing].sort()).toEqual(["lib/util.js", "src/a.ts", "src/components/button.tsx", "src/index.ts"]);
    expect(result.files.get("src/index.ts")).toBe('import { a } from "./a";\nexport { a };\n');
    expect(result.files.has("README.md")).toBe(false);
    expect(result.packageJson).toEqual(JSON.parse(PACKAGE_JSON));
  });

  it("keeps unsafe entries out of the listing and never reads them", async () => {
    const result = await read([
      entry("src/good.ts"),
      { name: `${TOP}/src/../../escape.ts`, content: "SECRET" },
      { name: "/abs/src/x.ts", content: "SECRET" },
      { name: `${TOP}/src\\win.ts`, content: "SECRET" },
      { name: `${TOP}/src/sym.ts`, type: "symlink", linkname: "/etc/passwd" },
      { name: `${TOP}/src/hard.ts`, type: "link", linkname: `${TOP}/src/good.ts` },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.listing).toEqual(["src/good.ts"]);
    expect([...result.files.values()].join("")).not.toContain("SECRET");
  });

  it("ignores an unparsable package.json", async () => {
    const result = await read([entry("package.json", "{not json"), entry("src/a.ts")]);
    expect(result.ok && result.packageJson).toBeNull();
  });

  it("writes nothing to disk: the archive code does not use the file system", () => {
    for (const file of ["src/core/archive.ts", "src/adapters/github.ts"]) {
      expect(readFileSync(file, "utf8")).not.toMatch(/node:fs|from "fs"|node:os|tmpdir|createWriteStream/);
    }
  });
});
