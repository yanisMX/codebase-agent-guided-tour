/**
 * Model and repository text (T4): plain text, with backtick spans rendered as inline code. Every
 * piece is a React text node, so markup, markdown and links in the text stay visible as text.
 */
export function splitInlineCode(text: string): { code: boolean; text: string }[] {
  return text
    .split("`")
    .map((part, i) => ({ code: i % 2 === 1, text: part }))
    // An unmatched trailing backtick leaves an odd last segment that was never closed: plain text.
    .map((segment, i, all) => (segment.code && i === all.length - 1 ? { code: false, text: "`" + segment.text } : segment))
    .filter((segment) => segment.text !== "");
}

export function InlineText({ text }: { text: string }) {
  return (
    <>
      {splitInlineCode(text).map((segment, i) =>
        segment.code ? (
          <code key={i} className="rounded bg-[var(--code-bg)] px-1 font-mono text-[0.9em]">
            {segment.text}
          </code>
        ) : (
          <span key={i}>{segment.text}</span>
        ),
      )}
    </>
  );
}
