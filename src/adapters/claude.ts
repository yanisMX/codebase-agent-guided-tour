import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ClaudePort } from "@/core/types";

/**
 * Production Claude adapter. One client per instance, `maxRetries` from config, structured output
 * through `output_config.format` built by `zodOutputFormat`, thinking left off. The port has no tools
 * parameter and this adapter never sends one (T1).
 *
 * `messages.parse` is `messages.create` followed by parsing; the adapter calls `create` with the same
 * `output_config` and parses the first text block itself, so token usage and `stop_reason` stay known
 * when the output cannot be parsed. A response that stopped on `max_tokens` is a `parse` failure.
 */
export function createClaudeAdapter(options: { apiKey: string; maxRetries: number; client?: Anthropic }): ClaudePort {
  const client = options.client ?? new Anthropic({ apiKey: options.apiKey, maxRetries: options.maxRetries });
  return {
    async complete(req) {
      let message;
      try {
        message = await client.messages.create(
          {
            model: req.model,
            max_tokens: req.maxTokens,
            system: req.system,
            messages: [{ role: "user", content: req.user }],
            output_config: { format: zodOutputFormat(req.schema as Parameters<typeof zodOutputFormat>[0]) },
          },
          // `timeout` is per attempt; the signal covers the whole call, retries included, so nothing
          // outlives the time the analysis deadline left for it (T6).
          { timeout: req.timeoutMs, signal: AbortSignal.timeout(req.timeoutMs) },
        );
      } catch {
        // Never keep the SDK error: it can carry upstream bodies and headers (T5).
        return { ok: false, error: "upstream" };
      }
      const usage = { inputTokens: message.usage.input_tokens, outputTokens: message.usage.output_tokens };
      if (message.stop_reason !== "end_turn") return { ok: false, error: "parse", usage };
      const text = message.content.find((block) => block.type === "text");
      if (!text || text.type !== "text") return { ok: false, error: "parse", usage };
      try {
        return { ok: true, parsed: JSON.parse(text.text), usage };
      } catch {
        return { ok: false, error: "parse", usage };
      }
    },
  };
}
