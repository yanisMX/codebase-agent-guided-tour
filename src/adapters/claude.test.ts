import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { createClaudeAdapter } from "@/adapters/claude";

/** A stand-in for the Anthropic client (the system boundary): records the request, returns a canned message. */
function fakeClient(response: object | Error) {
  const requests: Record<string, unknown>[] = [];
  const options: unknown[] = [];
  const client = {
    messages: {
      async create(params: Record<string, unknown>, opts: unknown) {
        requests.push(params);
        options.push(opts);
        if (response instanceof Error) throw response;
        return response;
      },
    },
  } as unknown as Anthropic;
  return { client, requests, options };
}

const message = (text: string, stop_reason = "end_turn") => ({
  stop_reason,
  content: [{ type: "text", text }],
  usage: { input_tokens: 12, output_tokens: 7 },
});

const request = { model: "claude-haiku-5-5", system: "SYS", user: "USER", schema: z.object({ a: z.string() }), maxTokens: 100, timeoutMs: 5000 };

describe("Claude adapter (system boundary: the Anthropic client)", () => {
  it("sends instructions as system, material as the user turn, structured output, no tools, the timeout, and returns parsed output with usage", async () => {
    const { client, requests, options } = fakeClient(message('{"a":"x"}'));
    const result = await createClaudeAdapter({ apiKey: "k", maxRetries: 2, client }).complete(request);
    expect(result).toEqual({ ok: true, parsed: { a: "x" }, usage: { inputTokens: 12, outputTokens: 7 } });
    const sent = requests[0] as { output_config: { format: { type: string; schema: unknown } } } & Record<string, unknown>;
    expect(sent).toMatchObject({ model: "claude-haiku-5-5", max_tokens: 100, system: "SYS", messages: [{ role: "user", content: "USER" }] });
    expect(sent).not.toHaveProperty("tools");
    expect(sent).not.toHaveProperty("thinking");
    expect(sent.output_config.format.type).toBe("json_schema");
    expect(JSON.stringify(sent.output_config.format.schema)).toContain('"a"');
    expect(options[0]).toEqual({ timeout: 5000, signal: expect.any(AbortSignal) });
  });

  it("reports a response that stopped on max_tokens as a parse failure, with its usage", async () => {
    const { client } = fakeClient(message('{"a":"trunc', "max_tokens"));
    expect(await createClaudeAdapter({ apiKey: "k", maxRetries: 2, client }).complete(request)).toEqual({
      ok: false,
      error: "parse",
      usage: { inputTokens: 12, outputTokens: 7 },
    });
  });

  it("reports malformed JSON as a parse failure", async () => {
    const { client } = fakeClient(message("not json"));
    expect(await createClaudeAdapter({ apiKey: "k", maxRetries: 2, client }).complete(request)).toMatchObject({ ok: false, error: "parse" });
  });

  it("reports an API error as upstream without keeping the error (it can carry upstream bodies)", async () => {
    const { client } = fakeClient(new Error("429 secret-body-from-upstream"));
    const result = await createClaudeAdapter({ apiKey: "k", maxRetries: 2, client }).complete(request);
    expect(result).toEqual({ ok: false, error: "upstream" });
    expect(JSON.stringify(result)).not.toContain("secret-body");
  });

  it("bounds the whole call, SDK retries included, by the request timeout (T6: no attempt outlives the deadline)", async () => {
    // A client that keeps "retrying" until its signal aborts, like the SDK does between attempts.
    // Without a signal it never settles, so a missing signal fails this test by timeout.
    let seen: AbortSignal | undefined;
    const client = {
      messages: {
        create: (_params: unknown, opts: { signal?: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            seen = opts.signal;
            opts.signal?.addEventListener("abort", () => reject(new Error("aborted")));
          }),
      },
    } as unknown as Anthropic;
    const result = await createClaudeAdapter({ apiKey: "k", maxRetries: 2, client }).complete({ ...request, timeoutMs: 50 });
    expect(result).toEqual({ ok: false, error: "upstream" });
    expect(seen?.aborted).toBe(true);
  }, 1000);
});
