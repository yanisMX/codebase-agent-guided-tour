/**
 * "1 source file", "N source files" for the size refusals. `count` comes from the server and is
 * only trusted when it is a number; otherwise the fallback wording ("more than 200") stands in.
 */
export function sourceFiles(count: unknown, fallback: string): string {
  if (typeof count !== "number") return `${fallback} source files`;
  return count === 1 ? "1 source file" : `${count} source files`;
}
