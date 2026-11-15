/**
 * Static analysis (no AI): file tree, import graph, `package.json` fields and ranked candidate entry
 * points. Imports are extracted with a hand-written lexer (regexes), no dependency.
 */

export type ImportEdges = { internal: string[]; external: string[] };

export type Structure = {
  tree: string[];
  imports: Record<string, ImportEdges>;
  packageJson: Record<string, unknown>;
  entryPoints: string[];
};

const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const PACKAGE_FIELDS = ["name", "description", "main", "module", "exports", "bin", "scripts"] as const;
const CONVENTIONS = ["src/index", "src/main", "src/cli", "app/layout", "app/page", "lib/index"];
const MAX_ENTRY_POINTS = 20;

/** Module specifiers found in source text: `import … from`, `export … from`, `import()`, `require()`. */
export function extractSpecifiers(source: string): string[] {
  const found = new Set<string>();
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?[^"'`;]{0,1000}?\bfrom\s*["']([^"'\n]+)["']/g,
    /\bimport\s*["']([^"'\n]+)["']/g,
    /\bimport\s*\(\s*["']([^"'\n]+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"'\n]+)["']\s*\)/g,
  ];
  for (const re of patterns) for (const m of source.matchAll(re)) found.add(m[1]);
  return [...found];
}

function dirname(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

/** Joins and normalises; null when the result would leave the repository root. */
function resolvePath(fromDir: string, specifier: string): string | null {
  const out = fromDir === "" ? [] : fromDir.split("/");
  for (const part of specifier.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (out.length === 0) return null;
      out.pop();
    } else out.push(part);
  }
  return out.join("/");
}

/** Resolves a relative specifier against the listing: exact, with an extension, or an index file. */
function resolveRelative(from: string, specifier: string, listing: Set<string>): string | null {
  const base = resolvePath(dirname(from), specifier);
  if (base === null) return null;
  const withoutJsExt = base.replace(/\.(?:[mc]?js|jsx)$/, "");
  const candidates = [base, ...EXTENSIONS.map((e) => base + e), ...EXTENSIONS.map((e) => `${base}/index${e}`)];
  // TypeScript sources are imported with their emitted extension: "./a.js" means a.ts or a.tsx.
  if (withoutJsExt !== base) candidates.push(...EXTENSIONS.map((e) => withoutJsExt + e));
  return candidates.find((c) => listing.has(c)) ?? null;
}

function packageTargets(pkg: Record<string, unknown>): string[] {
  const targets: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") targets.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (typeof value === "object" && value !== null) Object.values(value).forEach(walk);
  };
  for (const field of ["main", "module", "exports", "bin"]) walk(pkg[field]);
  return targets;
}

/** `dist/x.js` -> `src/x.ts` when that source is in the listing. */
function targetToSource(target: string, listing: Set<string>): string | null {
  const clean = target.replace(/^\.\//, "");
  if (listing.has(clean)) return clean;
  const stem = clean.replace(/\.(?:[mc]?js|jsx|d\.ts)$/, "");
  const variants = [stem, stem.replace(/^(?:dist|build|out|lib)\//, "src/"), stem.replace(/^(?:dist|build|out)\//, "lib/")];
  for (const v of variants) for (const ext of EXTENSIONS) if (listing.has(v + ext)) return v + ext;
  return null;
}

export function analyseStructure(input: { listing: string[]; files: Map<string, string>; packageJson: unknown }): Structure {
  const listing = new Set(input.listing);
  const tree = [...input.listing].sort();

  const imports: Record<string, ImportEdges> = {};
  const importers = new Map<string, number>();
  for (const path of tree) {
    const internal = new Set<string>();
    const external = new Set<string>();
    for (const spec of extractSpecifiers(input.files.get(path) ?? "")) {
      if (spec.startsWith(".")) {
        const target = resolveRelative(path, spec, listing);
        if (target && target !== path) internal.add(target);
      } else {
        external.add(spec.startsWith("node:") || spec.startsWith("@") ? spec : spec.split("/")[0]);
      }
    }
    imports[path] = { internal: [...internal].sort(), external: [...external].sort() };
    for (const target of internal) importers.set(target, (importers.get(target) ?? 0) + 1);
  }

  const pkg: Record<string, unknown> = {};
  const rawPkg = typeof input.packageJson === "object" && input.packageJson !== null ? (input.packageJson as Record<string, unknown>) : {};
  for (const field of PACKAGE_FIELDS) if (rawPkg[field] !== undefined) pkg[field] = rawPkg[field];

  const entries: string[] = [];
  const add = (path: string | null) => {
    if (path && !entries.includes(path)) entries.push(path);
  };
  for (const target of packageTargets(rawPkg)) add(targetToSource(target, listing));
  for (const convention of CONVENTIONS) for (const path of tree) if (path.startsWith(convention + ".")) add(path);
  for (const path of tree) if (!importers.has(path)) add(path);

  return { tree, imports, packageJson: pkg, entryPoints: entries.slice(0, MAX_ENTRY_POINTS) };
}
