import { beforeEach, describe, expect, it, vi } from "vitest";

const constructed: unknown[] = [];
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    constructor(options: unknown) {
      constructed.push(options);
    }
  },
}));

import { config } from "@/config";
import { createClaudeAdapter } from "@/adapters/claude";

describe("Claude adapter: SDK client (T6)", () => {
  beforeEach(() => {
    constructed.length = 0;
  });

  it("creates the SDK client once, with the bounded retry count from config", () => {
    createClaudeAdapter({ apiKey: "test-key", maxRetries: config.models.sdkMaxRetries });
    expect(constructed).toEqual([{ apiKey: "test-key", maxRetries: 2 }]);
  });
});
