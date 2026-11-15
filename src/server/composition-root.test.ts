import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertFakesAllowed, resolveIpHashSalt } from "@/server/composition-root";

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

  it("loads fixture adapters only through a dynamic import, never a static one", () => {
    const source = readFileSync("src/server/composition-root.ts", "utf8");
    expect(source).not.toMatch(/^import .*adapters\/fixture/m);
    expect(source).toMatch(/import\("@\/adapters\/fixture-github"\)/);
  });

  it("uses IP_HASH_SALT when set, a fixed dev salt locally and in e2e mode, and no salt on Vercel without it (fail closed)", () => {
    expect(resolveIpHashSalt({ IP_HASH_SALT: "s3", VERCEL_ENV: "production" })).toBe("s3");
    expect(resolveIpHashSalt({})).toBeTruthy();
    expect(resolveIpHashSalt({ GUIDED_TOUR_FAKES: "1", VERCEL_ENV: "preview" })).toBeTruthy();
    expect(resolveIpHashSalt({ VERCEL_ENV: "production" })).toBeUndefined();
    expect(resolveIpHashSalt({ VERCEL_ENV: "preview", IP_HASH_SALT: "" })).toBeUndefined();
  });
});
