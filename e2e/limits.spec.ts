import { expect, test } from "@playwright/test";

const url = "/api/analyses";
const FRESH = "https://github.com/fixtures/fresh";

function lastLine(text: string) {
  return text
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { type: string; [k: string]: unknown })
    .at(-1);
}

// Each describe uses its own client IP (the server trusts only x-vercel-forwarded-for), so parallel tests never share a counter.
test.describe("daily limit per IP, through the route (seam 2, T6)", () => {
  test.use({ extraHTTPHeaders: { "x-vercel-forwarded-for": "203.0.113.11" } });

  test("refuses the 11th uncached analysis with the next UTC midnight; a client-sent X-Forwarded-For or X-Real-IP changes nothing", async ({ request }) => {
    for (let i = 0; i < 10; i++) {
      const res = await request.post(url, { data: { url: FRESH }, headers: { "x-forwarded-for": `192.0.2.${i}`, "x-real-ip": `192.0.2.${100 + i}` } });
      expect(lastLine(await res.text())?.type).toBe("tour");
    }
    const res = await request.post(url, { data: { url: FRESH }, headers: { "x-forwarded-for": "192.0.2.250", "x-real-ip": "192.0.2.251" } });
    const line = lastLine(await res.text());
    expect(line).toEqual({ type: "refused", refusal: { reason: "rate_limited", retryAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT00:00:00\.000Z$/) } });
    expect(new Date((line!.refusal as { retryAt: string }).retryAt).getTime()).toBeGreaterThan(Date.now());
  });
});

test.describe("daily limit per IP, on the landing (seam 2)", () => {
  test.use({ extraHTTPHeaders: { "x-vercel-forwarded-for": "203.0.113.12" } });

  test("shows the retry time in text, keeps the field editable, and still opens a cached repository", async ({ page, request }) => {
    // One analysis of a repository that stays cached, then nine more: ten slots used.
    expect(lastLine(await (await request.post(url, { data: { url: "https://github.com/fixtures/limit-cached" } })).text())?.type).toBe("tour");
    for (let i = 0; i < 9; i++) expect(lastLine(await (await request.post(url, { data: { url: FRESH } })).text())?.type).toBe("tour");

    await page.goto("/");
    const field = page.getByLabel("GitHub repository URL");
    await field.fill(FRESH);
    await page.getByRole("button", { name: "Show me the tour" }).click();

    const alert = page.getByRole("alert").filter({ hasText: "You've reached today's limit" });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole("heading", { name: "You've reached today's limit" })).toBeFocused();
    await expect(alert).toContainText(/You can generate another at .+ \(in \d+ (minutes?|hours?)\)\. Tours you've already opened still load instantly\./);
    await expect(field).toBeEditable();
    await expect(field).toHaveValue(FRESH);

    await field.fill("https://github.com/fixtures/limit-cached");
    await page.getByRole("button", { name: "Show me the tour" }).click();
    await expect(page).toHaveURL(/\/tour\/fixtures\/limit-cached\/[0-9a-f]{40}/);
  });
});

test.describe("global capacity, on the landing (seam 2)", () => {
  // The e2e server lifts the global cap so it cannot starve other tests; the refusal line is served to the page instead.
  test("shows the capacity message with the field still editable", async ({ page }) => {
    await page.route("**/api/analyses", (route) =>
      route.fulfill({
        contentType: "application/x-ndjson",
        body: JSON.stringify({ type: "refused", refusal: { reason: "at_capacity", retryAt: "2099-01-01T00:00:00.000Z" } }) + "\n",
      }),
    );
    await page.goto("/");
    const field = page.getByLabel("GitHub repository URL");
    await field.fill(FRESH);
    await page.getByRole("button", { name: "Show me the tour" }).click();
    const alert = page.getByRole("alert").filter({ hasText: "We've reached today's capacity" });
    await expect(alert).toContainText("used up for today");
    await expect(field).toBeEditable();
  });
});
