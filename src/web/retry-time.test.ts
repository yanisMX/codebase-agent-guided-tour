import { describe, expect, it } from "vitest";
import { describeRetry } from "@/web/retry-time";

describe("describeRetry", () => {
  const now = new Date("2026-11-15T10:00:00Z");
  it("rounds under an hour to minutes and longer to hours", () => {
    expect(describeRetry("2026-11-15T10:10:00Z", now, "en")?.relative).toBe("in 10 minutes");
    expect(describeRetry("2026-11-16T00:00:00Z", now, "en")?.relative).toBe("in 14 hours");
  });
  it("returns null for something that is not a date", () => {
    expect(describeRetry("soon", now, "en")).toBeNull();
  });
});
