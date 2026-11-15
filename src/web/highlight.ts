import "server-only";
import { codeToTokens, type BundledLanguage, type SpecialLanguage } from "shiki";

/**
 * Server-side syntax highlighting (T4, design.md "Code highlighting"). Shiki returns tokens, never
 * HTML; the page maps them to React spans, so no highlighter ships to the browser and nothing in
 * the repository's text is ever parsed as markup. One dark theme: each token carries one colour.
 */

export type CodeToken = { text: string; color: string };
export type CodeLine = CodeToken[];

// Every foreground colour of catppuccin-mocha passes 4.5:1 on `--code-bg` (design.md, "Code highlighting").
const THEME = "catppuccin-mocha";

/** Lines longer than this are left uncoloured: bounds the CPU a hostile file can cost per request (T12). */
const MAX_LINE_CHARS = 2000;

const LANGUAGES:Record<string, BundledLanguage> = {
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  tsx: "tsx",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
};

export function languageOf(path: string): BundledLanguage | SpecialLanguage {
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  return LANGUAGES[extension] ?? "text";
}

/** Tokens per line of `code`. Falls back to one uncoloured token per line if highlighting throws. */
export async function highlight(code: string, path: string): Promise<CodeLine[]> {
  try {
    const { tokens } = await codeToTokens(code, { lang: languageOf(path), theme: THEME, tokenizeMaxLineLength: MAX_LINE_CHARS });
    return tokens.map((line) =>
      line.map((token) => ({
        text: token.content,
        color: token.color ?? "",
      })),
    );
  } catch {
    return code.split("\n").map((text) => [{ text, color: "" }]);
  }
}
