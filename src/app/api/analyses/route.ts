import { after } from "next/server";
import { z } from "zod";
import { config } from "@/config";
import { getAnalyser } from "@/server/composition-root";
import type { AnalysisOutcome } from "@/core/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Next.js reads segment config statically: this literal mirrors config.route.maxDurationSeconds (300).
export const maxDuration = 300;

const Body = z.object({ url: z.string() }).strict();

/** Generic failure shape (T8): status, a request id, never an upstream message or stack. */
function failure(status: number, requestId: string) {
  return Response.json({ type: "failed", requestId }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Reads at most `max` bytes; returns null when the body is larger. */
async function readLimited(request: Request, max: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function terminalLine(outcome: AnalysisOutcome) {
  if (outcome.kind === "tour") {
    const { owner, name, sha } = outcome.tour.repo;
    return { type: "tour", href: `/tour/${owner}/${name}/${sha}`, cached: outcome.cached };
  }
  if (outcome.kind === "refused") return { type: "refused", refusal: outcome.refusal };
  return { type: "failed", requestId: outcome.requestId };
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();

  const text = await readLimited(request, config.limits.requestBodyBytes);
  if (text === null) return failure(413, requestId);

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return failure(400, requestId);
  }
  const body = Body.safeParse(json);
  if (!body.success) return failure(400, requestId);

  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  let open = true;
  const write = (line: object) => {
    if (!open) return;
    try {
      controller?.enqueue(encoder.encode(JSON.stringify(line) + "\n"));
    } catch {
      open = false;
    }
  };
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
    cancel() {
      open = false;
    },
  });

  // Detached from the response so a closed tab does not waste a paid analysis.
  const run = (async () => {
    let outcome: AnalysisOutcome;
    try {
      outcome = await (await getAnalyser()).analyse({
        repoUrl: body.data.url,
        clientIp: request.headers.get("x-vercel-forwarded-for"),
        requestId,
        onProgress: (e) => write({ type: "stage", ...e }),
      });
    } catch {
      outcome = { kind: "failed", requestId };
    }
    write(terminalLine(outcome));
    if (open) {
      open = false;
      try {
        controller?.close();
      } catch {
        // already closed
      }
    }
  })();
  after(() => run);

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
