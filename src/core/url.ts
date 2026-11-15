import { config } from "@/config";

const OWNER = /^[A-Za-z0-9-]{1,39}$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;

/** The one definition of a valid GitHub owner and repository name; the web layer reuses it (T2, T4). */
export function isValidRepositoryName(owner: string, repo: string): boolean {
  return OWNER.test(owner) && REPO.test(repo) && repo !== "." && repo !== "..";
}

export type ParsedRepository = { ok: true; owner: string; repo: string } | { ok: false };

const refuse: ParsedRepository = { ok: false };

/**
 * Repository URL parser (T2). Pure: no network. Accepts
 * https://[www.]github.com/<owner>/<repo>[.git][/][/tree/<anything>]; a /tree suffix is ignored.
 * Query and fragment are dropped.
 */
export function parseRepositoryUrl(input: string): ParsedRepository {
  const text = input.trim();
  if (text.length === 0 || text.length > config.limits.urlChars) return refuse;
  if (text.includes("\\")) return refuse;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return refuse;
  }
  if (url.protocol !== "https:") return refuse;
  if (url.hostname !== "github.com" && url.hostname !== "www.github.com") return refuse;
  if (url.username !== "" || url.password !== "") return refuse;

  // WHATWG drops a default port and resolves ".." before we see it; inspect the raw text too.
  const afterScheme = text.slice(text.indexOf("//") + 2);
  const authority = afterScheme.split(/[/?#]/, 1)[0];
  if (authority.includes(":") || authority.includes("@")) return refuse;
  const rawPath = afterScheme.slice(authority.length).split(/[?#]/, 1)[0];
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return refuse;
  }
  if (decodedPath.split("/").some((s) => s === "." || s === "..")) return refuse;
  if (decodedPath.includes("\\")) return refuse;

  const segments = url.pathname.split("/").slice(1);
  if (segments.length > 0 && segments[segments.length - 1] === "") segments.pop();
  if (segments.length < 2 || segments.some((s) => s === "")) return refuse;

  const [owner, rawRepo, ...rest] = segments;
  const repo = rawRepo.endsWith(".git") ? rawRepo.slice(0, -4) : rawRepo;
  if (!isValidRepositoryName(owner, repo)) return refuse;
  if (rest.length > 0 && !(rest[0] === "tree" && rest.length >= 2)) return refuse;

  return { ok: true, owner, repo };
}
