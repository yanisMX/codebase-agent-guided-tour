import { expect, test, type APIRequestContext } from "@playwright/test";

/** Reads the NDJSON a POST /api/analyses returns: every line, the last one is terminal. */
async function analyse(request: APIRequestContext, repo: string) {
  const response = await request.post("/api/analyses", { data: { url: `https://github.com/${repo}` } });
  const lines = (await response.text()).trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
  return { lines, terminal: lines.at(-1)! };
}

type PanelSighting = { panel: string; focused: boolean; stages: number; field: number };

test.describe("cached tours and in-flight sharing (seam 2)", () => {
  test("a cached repository shows 'Opening your tour...' with the repo and commit, then lands on the tour, with no stages", async ({ page, request }) => {
    await analyse(request, "fixtures/cached");

    // The page navigates away as soon as the panel is shown, and Playwright's locators wait for that
    // navigation, so the panel is recorded from inside the page (a binding, not page.evaluate: the CSP).
    const seen: PanelSighting[] = [];
    await page.exposeFunction("recordPanel", (entry: PanelSighting) => seen.push(entry));
    await page.addInitScript(() => {
      const report = (window as unknown as { recordPanel: (e: unknown) => void }).recordPanel;
      const sight = () => {
        const heading = document.getElementById("opening-heading");
        if (!heading) return;
        report({
          panel: heading.closest("section")?.textContent ?? "",
          focused: document.activeElement === heading,
          stages: document.querySelectorAll('[aria-label="Analysis stages"]').length,
          field: document.querySelectorAll("#repo-url").length,
        });
      };
      new MutationObserver(sight).observe(document, { subtree: true, childList: true });
      // Moving focus changes no node, so it is observed on its own.
      document.addEventListener("focusin", sight);
    });
    // Hold the tour page back so the panel stays on screen for a while.
    await page.route(/\/tour\/fixtures\/cached\//i, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      await route.continue();
    });
    await page.goto("/");
    await page.getByLabel("GitHub repository URL").fill("https://github.com/Fixtures/Cached");
    await page.getByRole("button", { name: "Show me the tour" }).click();

    await expect(page).toHaveURL(/\/tour\/fixtures\/cached\/[0-9a-f]{40}$/i);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0].panel).toContain("Opening your tour...");
    expect(seen[0].panel).toMatch(/fixtures\/cached at commit\s*0123456/i);
    expect(seen.every((e) => e.stages === 0 && e.field === 0)).toBe(true);
    // Focus moves to the heading after the render commits, so a later sighting has it.
    expect(seen.some((e) => e.focused)).toBe(true);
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
