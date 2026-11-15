import type { AnalysisConfig } from "@/config";
import type { ClaudeUsage } from "@/core/types";

const HAIKU_HIGHER_PRICE_ABOVE_TOKENS = 100_000;

/** `ceil(chars / charsPerToken)`: the planning estimate for input tokens (spike: chars / 3 was too low). */
export function estimateTokens(chars: number, charsPerToken: number): number {
  return Math.ceil(chars / charsPerToken);
}

/** USD for one Haiku request: the higher price applies to the whole request above 100,000 input tokens. */
export function haikuRequestCost(models: AnalysisConfig["models"], usage: ClaudeUsage): number {
  const p = models.haiku.usdPerMTok;
  const high = usage.inputTokens > HAIKU_HIGHER_PRICE_ABOVE_TOKENS;
  return (usage.inputTokens * (high ? p.inAbove100k : p.in) + usage.outputTokens * (high ? p.outAbove100k : p.out)) / 1_000_000;
}

export function sonnetRequestCost(models: AnalysisConfig["models"], usage: ClaudeUsage): number {
  const p = models.sonnet.usdPerMTok;
  return (usage.inputTokens * p.in + usage.outputTokens * p.out) / 1_000_000;
}

/**
 * Planned (not measured) cost of one request: `ceil(chars / charsPerToken)` input tokens plus the
 * fixed request overhead, and `max_tokens` output tokens (T6: the output is never assumed smaller).
 * `chars` is the whole prompt (system plus user turn), so the delimiters and instructions are counted.
 */
export function estimateRequestCost(config: AnalysisConfig, model: "haiku" | "sonnet", promptChars: number): number {
  const usage = {
    inputTokens: estimateTokens(promptChars, config.limits.charsPerToken) + config.limits.requestOverheadTokens,
    outputTokens: config.models[model].maxTokens,
  };
  return model === "haiku" ? haikuRequestCost(config.models, usage) : sonnetRequestCost(config.models, usage);
}

/** Measured token totals and cost of one analysis. */
export function createUsageMeter(models: AnalysisConfig["models"]) {
  const haiku = { inputTokens: 0, outputTokens: 0 };
  const sonnet = { inputTokens: 0, outputTokens: 0 };
  let costUsd = 0;
  return {
    addHaiku(usage?: ClaudeUsage) {
      if (!usage) return;
      haiku.inputTokens += usage.inputTokens;
      haiku.outputTokens += usage.outputTokens;
      costUsd += haikuRequestCost(models, usage);
    },
    addSonnet(usage?: ClaudeUsage) {
      if (!usage) return;
      sonnet.inputTokens += usage.inputTokens;
      sonnet.outputTokens += usage.outputTokens;
      costUsd += sonnetRequestCost(models, usage);
    },
    totals: () => ({ haiku: { ...haiku }, sonnet: { ...sonnet }, costUsd }),
  };
}
export type UsageMeter = ReturnType<typeof createUsageMeter>;
