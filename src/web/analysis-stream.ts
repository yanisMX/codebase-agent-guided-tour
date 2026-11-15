// Hand-written guard instead of Zod: Zod 4 probes `Function("")` for its JIT path, which the
// production CSP (no 'unsafe-eval') reports as a violation in the browser console.

export type StreamLine =
  | { type: "stage"; stage: string; [k: string]: unknown }
  | { type: "tour"; href: string; cached: boolean }
  | { type: "refused"; refusal: { reason: string; [k: string]: unknown } }
  | { type: "failed"; requestId: string };
export type Terminal = Exclude<StreamLine, { type: "stage" }>;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parseStreamLine(raw: string): StreamLine | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  switch (value.type) {
    case "stage":
      return typeof value.stage === "string" ? (value as StreamLine) : null;
    case "tour":
      return typeof value.href === "string" && typeof value.cached === "boolean" ? (value as StreamLine) : null;
    case "refused":
      return isRecord(value.refusal) && typeof value.refusal.reason === "string" ? (value as StreamLine) : null;
    case "failed":
      return typeof value.requestId === "string" ? (value as StreamLine) : null;
    default:
      return null;
  }
}

/**
 * Reads the NDJSON response of POST /api/analyses and returns its terminal line.
 * Resolves to null when the stream ends without one (treated as a failure by the caller).
 */
export async function readTerminalLine(response: Response, onStage?: (line: StreamLine) => void): Promise<Terminal | null> {
  if (!response.body) return null;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let terminal: Terminal | null = null;
  const handle = (raw: string) => {
    if (!raw.trim()) return;
    const line = parseStreamLine(raw);
    if (!line) return;
    if (line.type === "stage") onStage?.(line);
    else terminal = line;
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(handle);
  }
  handle(buffer);
  return terminal;
}
