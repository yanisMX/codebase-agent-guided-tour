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

  test("streams the four stages in order, then exactly one terminal line pointing at the tour", async ({ request }) => {
    const res = await request.post(url, { data: { url: "https://github.com/fixtures/valid" } });
    const lines = parseLines(await res.text());
    expect(lines.slice(0, 2)).toEqual([
      { type: "stage", stage: "downloading" },
      { type: "stage", stage: "reading_structure" },
    ]);
    expect(lines.filter((l) => l.type === "stage").map((l) => l.stage)).toEqual([
      "downloading",
      "reading_structure",
      "summarising",
      "summarising",
      "composing",
    ]);
    expect(lines.filter((l) => ["tour", "refused", "failed"].includes(l.type))).toHaveLength(1);
    expect(lines.at(-1)).toEqual({ type: "tour", href: `/tour/fixtures/valid/${"0123456789abcdef0123456789abcdef01234567"}`, cached: false });
  });

  test("a tour the validator rejects ends in failed and is never shown", async ({ request }) => {
    const res = await request.post(url, { data: { url: "https://github.com/fixtures/bad-model" } });
    const lines = parseLines(await res.text());
    expect(lines.at(-1)).toEqual({ type: "failed", requestId: expect.any(String) });
    const page = await request.get("/tour/fixtures/bad-model/0123456789abcdef0123456789abcdef01234567");
    expect(page.status()).toBe(404);
  });

  for (const [repo, refusal] of [
    ["fixtures/private", { reason: "not_found" }],
    ["fixtures/missing", { reason: "not_found" }],
    ["fixtures/no-roots", { reason: "no_source_roots" }],
    ["fixtures/python", { reason: "not_typescript" }],
    ["fixtures/too-many", { reason: "too_many_files", count: 201 }],
    ["fixtures/too-big", { reason: "too_large" }],
  ] as const) {
    test(`refuses ${repo} as ${refusal.reason}`, async ({ request }) => {
      const res = await request.post(url, { data: { url: `https://github.com/${repo}` } });
      expect(parseLines(await res.text()).at(-1)).toEqual({ type: "refused", refusal });
    });
  }

  test("an upstream GitHub failure ends in failed with a request id and no upstream detail", async ({ request }) => {
    const res = await request.post(url, { data: { url: "https://github.com/fixtures/github-down" } });
    expect(parseLines(await res.text())).toEqual([{ type: "failed", requestId: expect.any(String) }]);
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
