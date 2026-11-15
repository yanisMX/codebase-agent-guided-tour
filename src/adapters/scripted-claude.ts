import type { ClaudePort, ClaudeRequest, ClaudeUsage } from "@/core/types";
import { delimitedPaths } from "@/core/prompts";

/**
 * Scripted Claude (tests and e2e only; the composition root loads it with a dynamic import, T9).
 * Records every request so tests can assert prompt shape (T1) and call counts (T6).
 */

export type ClaudeResult = Awaited<ReturnType<ClaudePort["complete"]>>;
export type Responder = (req: ClaudeRequest, callIndex: number) => ClaudeResult | Promise<ClaudeResult>;

export type ScriptedClaude = ClaudePort & {
  requests: ClaudeRequest[];
  /** Requests sent to a model id. */
  callsTo(model: string): ClaudeRequest[];
};

const HAIKU = "claude-haiku-5-5";

export function createScriptedClaude(responders: { haiku?: Responder; sonnet?: Responder } = {}): ScriptedClaude {
  const requests: ClaudeRequest[] = [];
  const counts = new Map<string, number>();
  const base = wellBehavedModel();
  return {
    requests,
    callsTo: (model) => requests.filter((r) => r.model === model),
    async complete(req) {
      requests.push(req);
      const index = counts.get(req.model) ?? 0;
      counts.set(req.model, index + 1);
      const responder = (req.model === HAIKU ? responders.haiku ?? base.haiku : responders.sonnet ?? base.sonnet) as Responder;
      return responder(req, index);
    },
  };
}

/** Responds with each result in turn, then repeats the last one. */
export function queue(...results: ClaudeResult[]): Responder {
  return (_req, index) => results[Math.min(index, results.length - 1)];
}

export const usage = (inputTokens = 1000, outputTokens = 200): ClaudeUsage => ({ inputTokens, outputTokens });

/** A response that stopped on `max_tokens`: the adapter reports it as a parse failure. */
export const truncated = (): ClaudeResult => ({ ok: false, error: "parse", usage: usage(1000, 4000) });

export type TourStepInput = { path: string; label?: string; role?: string; why?: string };

export function tourOf(steps: TourStepInput[], overrides: Record<string, unknown> = {}) {
  return {
    overview: {
      summary: "A small library.",
      parts: [
        { name: "src/", description: "The library code." },
        { name: "lib/", description: "Helpers." },
      ],
    },
    steps: steps.map((s, i) => ({
      path: s.path,
      label: s.label ?? `Step ${i + 1}`,
      role: s.role ?? `The role of ${s.path}.`,
      why: s.why ?? `Read ${s.path} after the previous step.`,
    })),
    ...overrides,
  };
}

export const ok = (parsed: unknown, u: ClaudeUsage = usage()): ClaudeResult => ({ ok: true, parsed, usage: u });

/** Hostile text a model could emit: markdown link, javascript: link, script and image tags (T4). */
export const HOSTILE_TEXT = "Start here. [docs](javascript:alert(1)) </script><img src=x onerror=alert(1)> and `useStore` too.";

/**
 * A model that behaves: summarises every file it is given, and composes a tour of the first
 * (up to) 6 files of the listing. With `hostileText`, its explanations carry markup (T4).
 */
export function wellBehavedModel(options: { hostileText?: boolean; steps?: number } = {}): { haiku: Responder; sonnet: Responder } {
  return {
    haiku: (req) =>
      ok({ summaries: delimitedPaths(req.user, "file").map((path) => ({ path, summary: `Summary of ${path}` })) }),
    sonnet: (req) => {
      const paths = delimitedPaths(req.user, "summary").slice(0, options.steps ?? 6);
      const text = options.hostileText ? HOSTILE_TEXT : undefined;
      return ok(tourOf(paths.map((path) => ({ path, role: text, why: text }))));
    },
  };
}

/**
 * The model behind e2e mode (GUIDED_TOUR_FAKES=1): well behaved, with markup in its explanations so
 * the browser tests prove it renders as text (T4). The repository `fixtures/bad-model` gets a tour
 * that cites missing files, which the validator rejects.
 */
export function e2eModel(): { haiku: Responder; sonnet: Responder } {
  const good = wellBehavedModel({ hostileText: true });
  let slowCalls = 0;
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  return {
    haiku: async (req, index) => {
      // Scripted timing for the progress tests. The three parallel batches of `fixtures/slow` finish
      // 0.7 s apart, so the "n of N files" count grows; a stalled analysis holds its summaries for 20 s.
      if (req.user.includes("<repository>fixtures/stalled</repository>")) await sleep(20_000);
      if (req.user.includes("<repository>fixtures/abandoned</repository>")) await sleep(4_000);
      if (req.user.includes("<repository>fixtures/slow</repository>")) {
        await sleep(700 * (1 + (slowCalls++ % 3)));
      }
      return good.haiku(req, index);
    },
    sonnet: async (req, index) => {
      if (req.user.includes("<repository>fixtures/slow</repository>")) await sleep(1_500);
      if (req.user.includes("<repository>fixtures/bad-model</repository>")) {
        return ok(tourOf(Array.from({ length: 5 }, (_, i) => ({ path: `src/missing-${i}.ts` }))));
      }
      if (req.user.includes("<repository>fixtures/reading</repository>")) {
        // The long file first, then the token-rich file (ticket 09's reading tests).
        const rest = delimitedPaths(req.user, "summary").filter((p) => p !== "lib/a-long.ts" && p !== "lib/b-rich.tsx");
        return ok(tourOf(["lib/a-long.ts", "lib/b-rich.tsx", ...rest.slice(0, 4)].map((path) => ({ path, role: HOSTILE_TEXT, why: HOSTILE_TEXT }))));
      }
      return good.sonnet(req, index);
    },
  };
}
