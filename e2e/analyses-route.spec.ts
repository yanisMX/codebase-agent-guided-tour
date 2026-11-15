import { expect, test } from "@playwright/test";

const url = "/api/analyses";

function parseLines(text: string) {
  return text
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { type: string; [k: string]: unknown });
}

test.describe("POST /api/analyses (seam 2, T8)", () => {
  test("streams NDJSON ending in exactly one refused line for a bad URL", async ({ request }) => {
    const res = await request.post(url, { data: { url: "https://169.254.169.254/x" } });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/x-ndjson");
    const lines = parseLines(await res.text());
    expect(lines).toEqual([{ type: "refused", refusal: { reason: "invalid_url" } }]);
  });

  test("streams exactly one failed line (request id only) for a valid URL, for now", async ({ request }) => {
    const res = await request.post(url, { data: { url: "https://github.com/owner/repo" } });
    const lines = parseLines(await res.text());
    const terminals = lines.filter((l) => ["tour", "refused", "failed"].includes(l.type));
    expect(terminals).toHaveLength(1);
    expect(lines.at(-1)).toEqual({ type: "failed", requestId: expect.any(String) });
  });

  test("refuses an over-300-character URL as invalid_url", async ({ request }) => {
    const res = await request.post(url, { data: { url: `https://github.com/owner/${"r".repeat(300)}` } });
    expect(parseLines(await res.text())).toEqual([{ type: "refused", refusal: { reason: "invalid_url" } }]);
  });

  test("rejects a body over 2 KB with the generic failure shape", async ({ request }) => {
    const res = await request.post(url, { data: { url: "x".repeat(2100) } });
    expect(res.status()).toBe(413);
    expect(await res.json()).toEqual({ type: "failed", requestId: expect.any(String) });
  });

  for (const [name, data] of [
    ["a body that is not an object", "just a string"],
    ["a missing url", {}],
    ["a non-string url", { url: 42 }],
    ["extra keys", { url: "https://github.com/o/r", extra: true }],
    ["an array", [1, 2]],
  ] as const) {
    test(`rejects ${name} with the generic failure shape and no internals`, async ({ request }) => {
      const res = await request.post(url, { data });
      expect(res.status()).toBe(400);
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({ type: "failed", requestId: expect.any(String) });
      expect(text).not.toMatch(/zod|stack|\/Users\/|node_modules|at \w+/i);
    });
  }

  test("rejects malformed JSON without leaking the parser message", async ({ request }) => {
    const res = await request.post(url, { headers: { "content-type": "application/json" }, data: "{not json" });
    expect(res.status()).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ type: "failed", requestId: expect.any(String) });
    expect(text).not.toMatch(/JSON|position|token/i);
  });

  test("carries the security headers like every response", async ({ request }) => {
    const res = await request.post(url, { data: { url: "x" } });
    expect(res.headers()["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  });
});
