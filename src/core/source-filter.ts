/** Source-file filter (architecture.md): decides which archive paths count as source files. */

export const SOURCE_ROOTS = ["src", "app", "lib"] as const;

const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const EXCLUDED_SEGMENTS = new Set(["node_modules", "dist", "build", "out", ".next", "coverage", "vendor"]);
const LOCKFILES = new Set(["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb"]);

/** True when the first segment of a normalised path is one of the folders we read. */
export function isUnderSourceRoot(segments: string[]): boolean {
  return segments.length > 0 && (SOURCE_ROOTS as readonly string[]).includes(segments[0]);
}

/** Path-only part of the filter. The size cap is applied by the archive reader, from the tar header. */
export function isSourcePath(segments: string[]): boolean {
  if (segments.length < 2 || !isUnderSourceRoot(segments)) return false;
  const name = segments[segments.length - 1];
  if (!EXTENSIONS.some((ext) => name.endsWith(ext))) return false;
  const folders = segments.slice(0, -1);
  if (folders.some((s) => EXCLUDED_SEGMENTS.has(s) || s === "__tests__")) return false;
  if (LOCKFILES.has(name)) return false;
  if (/\.d\.[mc]?ts$/.test(name)) return false;
  if (/\.(test|spec|min|generated|gen)\./.test(name)) return false;
  return true;
}
