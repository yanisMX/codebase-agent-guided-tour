import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const FAILURE_HEADING = "Something went wrong while building the tour";

async function start(page: Page, repo: string) {
  await page.goto("/");
  await page.getByLabel("GitHub repository URL").fill(`https://github.com/${repo}`);
  await page.getByRole("button", { name: "Show me the tour" }).click();
}

/** Records every text the single live region takes, through a binding (page.evaluate trips the CSP). */
async function recordAnnouncements(page: Page) {
  const announced: string[] = [];
  await page.exposeFunction("recordAnnouncement", (text: string) => announced.push(text));
  await page.addInitScript(() => {
    const report = (window as unknown as { recordAnnouncement: (t: string) => void }).recordAnnouncement;
    let last = "";
    new MutationObserver(() => {
      const text = document.querySelector("[data-live-region]")?.textContent?.trim() ?? "";
      if (text && text !== last) report(text);
      last = text;
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  return announced;
}

test.describe("analysis progress (seam 2)", () => {
  test("shows the four stages in order with a growing file count, then lands on the tour", async ({ page }) => {
    const announced = await recordAnnouncements(page);
    await start(page, "fixtures/slow");

    const heading = page.getByRole("heading", { name: "Building your tour of fixtures/slow" });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    await expect(page.getByLabel("GitHub repository URL")).toHaveCount(0);

    const stages = page.getByRole("list", { name: "Analysis stages" }).getByRole("listitem");
    await expect(stages).toHaveCount(4);
    await expect(stages.nth(0)).toContainText("Downloading the repository");
    await expect(stages.nth(2)).toContainText("Summarising files");

    await expect(stages.nth(2)).toContainText("25 of 60 files");
    await expect(stages.nth(2)).toContainText("in progress");
    await expect(stages.nth(0)).toContainText("done");
    await expect(stages.nth(3)).toContainText("pending");
    await expect(stages.nth(2)).toContainText("50 of 60 files");
    await expect(stages.nth(3)).toContainText("in progress");
    await expect(stages.nth(2)).toContainText("done");
    await expect(page).toHaveURL(/\/tour\/fixtures\/slow\//);

    // One announcement per stage change, in order, never repeated, no counts. The first two stages can
    // pass within one render, so they may be coalesced; the later two take seconds and never are.
    const labels = ["Downloading the repository", "Reading the structure", "Summarising files", "Composing your tour"];
    expect(announced.slice(-2)).toEqual(labels.slice(2));
    expect(new Set(announced).size).toBe(announced.length);
    expect(announced.every((text) => labels.includes(text))).toBe(true);
    expect(announced).toEqual(labels.filter((label) => announced.includes(label)));
  });

  test("Cancel and edit URL abandons the wait, keeps the URL and focuses the field", async ({ page }) => {
    await start(page, "fixtures/stalled");
    await expect(page.getByRole("heading", { name: "Building your tour of fixtures/stalled" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel and edit URL" }).click();
    const field = page.getByLabel("GitHub repository URL");
    await expect(field).toHaveValue("https://github.com/fixtures/stalled");
    await expect(field).toBeFocused();
    await expect(page.getByRole("heading", { name: /Building your tour/ })).toHaveCount(0);
  });

  test("after 60 s in the summarising stage a 'taking longer than usual' line appears", async ({ page }) => {
    await page.clock.install();
    await start(page, "fixtures/stalled");
    await expect(page.getByRole("listitem").filter({ hasText: "Summarising files" })).toContainText("in progress");
    await expect(page.getByText(/taking longer than usual/)).toHaveCount(0);
    await page.clock.fastForward(61_000);
    await expect(page.getByText("This one is taking longer than usual. Large repositories can take a couple of minutes.")).toBeVisible();
  });

  test("under prefers-reduced-motion the spinner is replaced by a static glyph", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await start(page, "fixtures/stalled");
    const current = page.getByRole("listitem").filter({ hasText: "Summarising files" });
    await expect(current).toContainText("in progress");
    await expect(current.locator("[data-glyph='static']")).toBeVisible();
    await expect(current.locator("[data-glyph='spinner']")).toBeHidden();
  });

  test("with motion allowed the in-progress stage shows the spinner", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await start(page, "fixtures/stalled");
    const current = page.getByRole("listitem").filter({ hasText: "Summarising files" });
    await expect(current.locator("[data-glyph='spinner']")).toBeVisible();
    await expect(current.locator("[data-glyph='static']")).toBeHidden();
  });
});

test.describe("recoverable failure (seam 2)", () => {
  test("a failure shows the fixed text and a request id, keeps the URL, focuses the heading, and Edit URL focuses the field", async ({ page }) => {
    await start(page, "fixtures/github-down");
    const alert = page.getByRole("alert").filter({ hasText: FAILURE_HEADING });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole("heading", { name: FAILURE_HEADING })).toBeFocused();
    await expect(alert).toContainText("That's on us, not your repository. Nothing was saved.");
    await expect(page.getByText(/Request id: [0-9a-f-]{36}/)).toBeVisible();
    await expect(page.getByLabel("GitHub repository URL")).toHaveValue("https://github.com/fixtures/github-down");
    await page.getByRole("button", { name: "Edit URL" }).click();
    await expect(page.getByLabel("GitHub repository URL")).toBeFocused();
  });

  test("Retry re-submits the same URL and can succeed", async ({ page }) => {
    await start(page, "fixtures/flaky");
    await expect(page.getByRole("alert").filter({ hasText: FAILURE_HEADING })).toBeVisible();
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page).toHaveURL(/\/tour\/fixtures\/flaky\//);
  });

  test("offline shows its message with Retry; Retry works once back online", async ({ page, context }) => {
    await page.goto("/");
    await page.getByLabel("GitHub repository URL").fill("https://github.com/fixtures/valid");
    await context.setOffline(true);
    await page.getByRole("button", { name: "Show me the tour" }).click();
    const alert = page.getByRole("alert").filter({ hasText: "You seem to be offline" });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole("heading", { name: "You seem to be offline" })).toBeFocused();
    await expect(page.getByRole("button", { name: "Edit URL" })).toHaveCount(0);
    await context.setOffline(false);
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page).toHaveURL(/\/tour\/fixtures\/valid\//);
  });

  test("no upstream text reaches the page (T8)", async ({ page }) => {
    await page.route("**/api/analyses", (route) =>
      route.fulfill({
        contentType: "application/x-ndjson",
        body: JSON.stringify({ type: "failed", requestId: "req-123", message: "UPSTREAM-SECRET anthropic 529 stack", error: "boom" }) + "\n",
      }),
    );
    await start(page, "fixtures/valid");
    await expect(page.getByText("Request id: req-123")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("UPSTREAM-SECRET");
    await expect(page.locator("body")).not.toContainText("boom");

    await page.unroute("**/api/analyses");
    await page.route("**/api/analyses", (route) =>
      route.fulfill({
        contentType: "application/x-ndjson",
        body: JSON.stringify({ type: "refused", refusal: { reason: "not_found", message: "UPSTREAM-SECRET 404 body" } }) + "\n",
      }),
    );
    await page.getByRole("button", { name: "Edit URL" }).click();
    await page.getByRole("button", { name: "Show me the tour" }).click();
    await expect(page.getByText("We can't see that repository")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("UPSTREAM-SECRET");
  });
});

for (const viewport of [
  { name: "390 px", width: 390, height: 844 },
  { name: "1440 px", width: 1440, height: 900 },
]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(`axe at ${viewport.name}, ${scheme} (seam 2)`, () => {
      test.use({ viewport: { width: viewport.width, height: viewport.height }, colorScheme: scheme });

      test("progress state has no violations", async ({ page }) => {
        await start(page, "fixtures/stalled");
        await expect(page.getByRole("listitem").filter({ hasText: "Summarising files" })).toContainText("in progress");
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });

      test("failure state has no violations", async ({ page }) => {
        await start(page, "fixtures/github-down");
        await expect(page.getByRole("alert").filter({ hasText: FAILURE_HEADING })).toBeVisible();
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    });
  }
}
