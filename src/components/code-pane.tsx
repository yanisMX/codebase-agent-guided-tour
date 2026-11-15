import type { CSSProperties } from "react";
import type { CodeLine } from "@/web/highlight";

/**
 * The file's code as highlighted tokens (T4). Every token is a React text node inside a span whose
 * colours are CSS variables, so nothing in the repository's text is parsed as markup. Line numbers
 * are a CSS counter (`.line::before`), so copying code does not copy them. The region is
 * focusable so keyboard users can scroll it, and it carries the path in its accessible name.
 */
export function CodePane({
  path,
  lines,
  totalLines,
  truncated,
  githubUrl,
  compact = false,
}: {
  path: string;
  lines: CodeLine[];
  totalLines: number;
  truncated: boolean;
  githubUrl: string;
  /** Inline use (the landing's example): no sticky full-height column, the code region scrolls at 18 rem. */
  compact?: boolean;
}) {
  return (
    <div
      className={
        "flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-[var(--code-bg)]" +
        (compact ? "" : " lg:sticky lg:top-[calc(var(--header-h)+var(--stepper-h)+0.5rem)] lg:h-[calc(100dvh-var(--header-h)-var(--stepper-h)-1rem)]")
      }
    >
      <div className="border-b border-border px-4 py-2 text-sm text-muted-foreground">
        {totalLines} {totalLines === 1 ? "line" : "lines"}
      </div>
      <div
        role="region"
        aria-label={`Code of ${path}`}
        tabIndex={0}
        className={"min-h-0 flex-1 overflow-auto bg-[var(--code-bg)] " + (compact ? "max-h-72" : "max-h-[70dvh] lg:max-h-none")}
      >
        <pre className="code-pre font-mono text-sm leading-normal">
          <code>
            {lines.map((line, i) => (
              <span key={i}>
                <span className="line">
                  {line.map((token, j) => (
                    <span key={j} className="tok" style={{ "--tok-light": token.light, "--tok-dark": token.dark } as CSSProperties}>
                      {token.text}
                    </span>
                  ))}
                </span>
                {i < lines.length - 1 ? "\n" : null}
              </span>
            ))}
          </code>
        </pre>
        {truncated && (
          <p className="sticky left-0 border-t border-border px-4 py-3 text-sm text-muted-foreground">
            Showing the first {lines.length} of {totalLines} lines.{" "}
            <a href={githubUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center text-primary underline">
              View the full file on GitHub<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
