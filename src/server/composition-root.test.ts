import { describe, expect, it } from "vitest";
import { assertFakesAllowed } from "@/server/composition-root";

describe("composition root guard (T9)", () => {
  it("refuses to start with fakes enabled in production", () => {
    expect(() => assertFakesAllowed({ GUIDED_TOUR_FAKES: "1", VERCEL_ENV: "production" })).toThrow(/production/);
  });

  it("allows fakes in preview, development and test", () => {
    expect(() => assertFakesAllowed({ GUIDED_TOUR_FAKES: "1", VERCEL_ENV: "preview" })).not.toThrow();
    expect(() => assertFakesAllowed({ GUIDED_TOUR_FAKES: "1" })).not.toThrow();
  });

  it("allows production without fakes", () => {
    expect(() => assertFakesAllowed({ VERCEL_ENV: "production" })).not.toThrow();
  });
});
