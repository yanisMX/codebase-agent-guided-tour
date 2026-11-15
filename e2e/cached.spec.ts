import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext } from "@playwright/test";

/** Reads the NDJSON a POST /api/analyses returns: every line, the last one is terminal. */
async function analyse(request: APIRequestContext, repo: string) {
  const response = await request.post("/api/analyses", { data: { url: `https://github.com/${repo}` } });
  const lines = (await response.text()).trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
  return { lines, terminal: lines.at(-1)! };
}

test.describe("cached tours and in-flight sharing (seam 2)", () => {
  test("a cached repository shows 'Opening your tour...' with the repo and commit, then lands on the tour, with no stages", async ({ page, request }) => {
    const first = await analyse(request, "fixtures/cached");
    expect(first.terminal).toMatchObject({ type: "tour" });
    const href = String(first.terminal.href);

    // Hold the tour page back so the panel stays on screen long enough to be observed.
    await page.route("**/tour/fixtures/cached/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      await route.continue();
    });
    await page.goto("/");
    await page.getByLabel("GitHub repository URL").fill("https://github.com/Fixtures/Cached");
    await page.getByRole("button", { name: "Show me the tour" }).click();

    const heading = page.getByRole("heading", { name: "Opening your tour..." });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    await expect(page.getByText("fixtures/cached at commit 0123456")).toBeVisible();
    await expect(page.getByRole("list", { name: "Analysis stages" })).toHaveCount(0);
    await expect(page.getByLabel("GitHub repository URL")).toHaveCount(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await expect(page).toHaveURL(new RegExp(`${href}$`));
  });

  test("a stored tour is opened by a second request without waiting or progress", async ({ request }) => {
    await analyse(request, "fixtures/cached");
    const second = await analyse(request, "fixtures/cached");
    expect(second.lines).toHaveLength(1);
    expect(second.terminal).toMatchObject({ type: "tour", cached: true });
  });

  test("closing the tab during an analysis does not stop it: a later request gets the cached tour", async ({ page, request }) => {
    await page.goto("/");
    await page.getByLabel("GitHub repository URL").fill("https://github.com/fixtures/abandoned");
    await page.getByRole("button", { name: "Show me the tour" }).click();
    await expect(page.getByRole("heading", { name: "Building your tour of fixtures/abandoned" })).toBeVisible();
    await page.close();

    // The analysis is still running: this request waits for it, then returns its tour (a stopped analysis
    // would have released the lock and this request would have analysed again, uncached).
    const retry = await analyse(request, "fixtures/abandoned");
    expect(retry.lines.some((l) => l.type === "stage" && l.stage === "waiting")).toBe(true);
    expect(retry.terminal).toMatchObject({ type: "tour", cached: true });
  });
});
