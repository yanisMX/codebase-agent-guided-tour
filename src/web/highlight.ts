import "server-only";
import { codeToTokens, type BundledLanguage, type SpecialLanguage } from "shiki";

/**
 * Server-side syntax highlighting (T4, design.md "Code highlighting"). Shiki returns tokens, never
 * HTML; the page maps them to React spans, so no highlighter ships to the browser and nothing in
 * the repository's text is ever parsed as markup. Two themes at once: each token carries a light
 * and a dark colour and CSS picks one from `prefers-color-scheme`.
 */

export type CodeToken = { text: string; light: string; dark: string };
export type CodeLine = CodeToken[];

// The high-contrast variants: the default github themes put comments and some keywords below 4.5:1
// on the code background (design.md: switch to them if a token fails; the e2e contrast test did).
const THEMES = { light: "github-light-high-contrast", dark: "github-dark-high-contrast" } as const;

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
    const { tokens } = await codeToTokens(code, { lang: languageOf(path), themes: THEMES, defaultColor: false, tokenizeMaxLineLength: MAX_LINE_CHARS });
    return tokens.map((line) =>
      line.map((token) => ({
        text: token.content,
        light: token.htmlStyle?.["--shiki-light"] ?? "",
        dark: token.htmlStyle?.["--shiki-dark"] ?? "",
      })),
    );
  } catch {
    return code.split("\n").map((text) => [{ text, light: "", dark: "" }]);
  }
}
