import { gzipSync } from "node:zlib";
import { pack } from "tar-stream";

/**
 * Fixture archive builder. Archives are built in memory as real `.tar.gz` bytes shaped like GitHub's
 * (everything under one `<owner>-<repo>-<sha>/` folder), so the archive reader meets real tar and gzip.
 */

export type FixtureEntry =
  | { name: string; content?: string | Buffer }
  | { name: string; type: "symlink" | "link"; linkname: string }
  | { name: string; type: "directory" };

export const TOP = "owner-repo-0123456";

export async function buildTarball(entries: FixtureEntry[]): Promise<Buffer> {
  const tar = pack();
  const chunks: Buffer[] = [];
  tar.on("data", (c) => chunks.push(c as Buffer));
  const done = new Promise<void>((resolve) => tar.on("end", () => resolve()));
  for (const entry of entries) {
    if ("type" in entry && (entry.type === "symlink" || entry.type === "link")) {
      tar.entry({ name: entry.name, type: entry.type, linkname: entry.linkname });
    } else if ("type" in entry) {
      tar.entry({ name: entry.name, type: "directory" });
    } else {
      tar.entry({ name: entry.name }, entry.content ?? "");
    }
  }
  tar.finalize();
  await done;
  return gzipSync(Buffer.concat(chunks));
}

const file = (path: string, content: string | Buffer = `export const x = "${path}";\n`) => ({ name: `${TOP}/${path}`, content });

export const PACKAGE_JSON = JSON.stringify({ name: "fixture", description: "A fixture", main: "dist/index.js", scripts: { build: "tsc" } });

/** A small, valid TypeScript repository. */
export function validEntries(): FixtureEntry[] {
  return [
    file("package.json", PACKAGE_JSON),
    file("README.md", "# fixture\n"),
    file("src/index.ts", 'import { a } from "./a";\nexport { a };\n'),
    file("src/a.ts"),
    file("src/components/button.tsx"),
    file("lib/util.js"),
  ];
}

export function manySourceFiles(count: number): FixtureEntry[] {
  return Array.from({ length: count }, (_, i) => file(`src/f${i}.ts`));
}

/** One 128 KB source file is the cap; this is 200 KB and minified. */
export const MINIFIED = "var a=1;".repeat(25_000);

/** Gzip bomb: tiny compressed, `megabytes` of zeros once inflated. Built lazily because it is big. */
export function gzipBomb(megabytes: number): Buffer {
  return gzipSync(Buffer.alloc(megabytes * 1024 * 1024));
}

export { file as entry };
