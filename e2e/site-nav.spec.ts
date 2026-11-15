import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

async function openTour(page: Page, request: APIRequestContext, repo: string, query = "") {
  const response = await request.post("/api/analyses", { data: { url: `https://github.com/${repo}` } });
  expect(await response.text()).toContain('"type":"tour"');
  await page.goto(`/tour/${repo}/${SHA}${query}`);
  // The shortcut and the buttons only work once the page has hydrated.
  await page.waitForLoadState("networkidle");
}

const bar = (page: Page) => page.getByRole("banner");
const dialog = (page: Page) => page.getByRole("dialog", { name: "Analyse a repository" });

test.describe("navigation bar on every screen (seam 2, story 28a)", () => {
  test("landing: the mark goes home, How it works and New analysis are in the bar, New analysis focuses the hero field", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(bar(page).getByRole("navigation", { name: "Site" })).toBeVisible();
    await expect(bar(page).getByRole("link", { name: "Guided tour" })).toHaveAttribute("href", "/");
    await expect(bar(page).getByRole("link", { name: "How it works" })).toHaveAttribute("href", "#how");
    await expect(bar(page).getByRole("button", { name: "Copy link" })).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 1200));
    await bar(page).getByRole("link", { name: "New analysis" }).click();
    await expect(page.getByLabel("GitHub repository URL")).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(400);
  });

  test("landing: Ctrl K / Cmd K focuses the hero field and opens no dialog", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByLabel("GitHub repository URL")).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("tour page: the bar shows the repository, the short commit, Copy link and New analysis; the mark goes home", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=2");
    await expect(bar(page).getByRole("link", { name: "fixtures/valid" })).toHaveAttribute("href", "https://github.com/fixtures/valid");
    const commit = bar(page).getByRole("link", { name: new RegExp(`^0123456, analysed at commit ${SHA}`) });
    await expect(commit).toHaveText("0123456");
    await expect(commit).toHaveAttribute("href", `https://github.com/fixtures/valid/commit/${SHA}`);
    await expect(bar(page).getByRole("button", { name: "Copy link" })).toBeVisible();
    await expect(bar(page).getByRole("button", { name: "New analysis" })).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");
    await expect(page.getByRole("banner")).toHaveCount(1); // the tour page has no header of its own any more
    await bar(page).getByRole("link", { name: "Guided tour" }).click();
    await expect(page).toHaveURL("/");
  });

  test("tour not found: the bar is there, with New analysis, without the repository chips and Copy link", async ({ page }) => {
    await page.goto(`/tour/fixtures/valid/${"f".repeat(40)}`);
    await expect(page.getByRole("heading", { name: "We couldn't find that tour" })).toBeVisible();
    await expect(bar(page).getByRole("link", { name: "Guided tour" })).toBeVisible();
    await expect(bar(page).getByRole("button", { name: "New analysis" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(bar(page).getByRole("link", { name: "fixtures/valid" })).toHaveCount(0);
    await expect(bar(page).getByRole("button", { name: "Copy link" })).toHaveCount(0);
    await expect(page.locator("[data-nav-context]")).toHaveCount(0);
  });

  test("an invalid tour path never puts its segments in the bar", async ({ page }) => {
    await page.goto(`/tour/fixtures/not%20a%20repo/${SHA}`);
    await expect(bar(page).getByRole("link", { name: /not a repo/ })).toHaveCount(0);
  });

  test("Copy link is announced once, in the single status region", async ({ page, request, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openTour(page, request, "fixtures/valid", "?step=2");
    await bar(page).getByRole("button", { name: "Copy link" }).click();
    await expect(bar(page).getByRole("button", { name: "Link copied" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(1);
    await expect(page.getByRole("status")).toHaveText("Link copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
  });
});

test.describe("New analysis dialog (seam 2, story 28a)", () => {
  test("a press that starts in the field and is released over the scrim does not close the dialog", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid");
    await bar(page).getByRole("button", { name: "New analysis" }).click();
    const box = await dialog(page).getByLabel("GitHub repository URL").boundingBox();
    await page.mouse.move(box!.x + 10, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(5, 700);
    await page.mouse.up();
    await expect(dialog(page)).toBeVisible();
  });

  test("the live region is inside the open modal dialog, where assistive technology can reach it", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid");
    await bar(page).getByRole("button", { name: "New analysis" }).click();
    await expect(dialog(page)).toBeVisible();
    // showModal() makes everything outside the dialog inert: a region out there is never announced.
    await expect(dialog(page).locator('[role="status"][aria-live="polite"]')).toHaveCount(1);
  });

  test("opens from a tour page with a visible label, the field focused, and Esc closes it and returns focus to the button", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=2");
    const trigger = bar(page).getByRole("button", { name: "New analysis" });
    await trigger.click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByText("Your current tour stays one click away.")).toBeVisible();
    await expect(dialog(page).getByLabel("GitHub repository URL")).toBeFocused();
    await expect(dialog(page).getByRole("button", { name: "Show me the tour" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(trigger).toBeFocused();
    // Nothing navigated: the same step is still there.
    await expect(page).toHaveURL(`/tour/fixtures/valid/${SHA}?step=2`);
    await expect(page.getByText("Step 2 of 6", { exact: true })).toBeVisible();
  });

  test("Ctrl K / Cmd K opens it, the Close button and the scrim close it, and the arrow keys do not move the step", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=2");
    await page.keyboard.press("ControlOrMeta+k");
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape"); // leave the field, then try the arrows from the dialog
    await expect(dialog(page)).toBeHidden();
    await page.keyboard.press("ControlOrMeta+k");
    await dialog(page).getByRole("heading", { name: "Analyse a repository" }).click();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Step 2 of 6", { exact: true })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Close" }).click();
    await expect(dialog(page)).toBeHidden();
    await page.keyboard.press("ControlOrMeta+k");
    await expect(dialog(page)).toBeVisible();
    await page.mouse.click(5, 700); // the scrim
    await expect(dialog(page)).toBeHidden();
  });

  test("a refusal shows in place, with the URL kept and the dialog still open", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid");
    await bar(page).getByRole("button", { name: "New analysis" }).click();
    await dialog(page).getByLabel("GitHub repository URL").fill("https://github.com/fixtures/python");
    await dialog(page).getByRole("button", { name: "Show me the tour" }).click();
    const alert = dialog(page).getByRole("alert");
    await expect(alert).toContainText("This isn't a TypeScript or JavaScript project");
    await expect(alert.getByRole("heading")).toBeFocused();
    await expect(dialog(page).getByLabel("GitHub repository URL")).toHaveValue("https://github.com/fixtures/python");
  });

  test("a successful analysis navigates to the new tour", async ({ page, request }) => {
    await openTour(page, request, "fixtures/reading");
    await bar(page).getByRole("button", { name: "New analysis" }).click();
    await dialog(page).getByLabel("GitHub repository URL").fill("https://github.com/fixtures/valid");
    await dialog(page).getByRole("button", { name: "Show me the tour" }).click();
    await page.waitForURL(/\/tour\/fixtures\/valid\/[0-9a-f]{40}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview of valid");
    await expect(bar(page).getByRole("link", { name: "fixtures/valid" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("closing it while an analysis runs abandons the wait with no confirmation, and keeps the typed URL", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid");
    const aborted: string[] = [];
    page.on("requestfailed", (r) => {
      if (r.url().includes("/api/analyses")) aborted.push(r.url());
    });
    let dialogs = 0;
    page.on("dialog", (d) => {
      dialogs++;
      void d.dismiss();
    });
    await bar(page).getByRole("button", { name: "New analysis" }).click();
    await dialog(page).getByLabel("GitHub repository URL").fill("https://github.com/fixtures/stalled");
    await dialog(page).getByRole("button", { name: "Show me the tour" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Building your tour of fixtures/stalled" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect.poll(() => aborted.length).toBeGreaterThan(0);
    expect(dialogs).toBe(0);
    await bar(page).getByRole("button", { name: "New analysis" }).click();
    await expect(dialog(page).getByLabel("GitHub repository URL")).toHaveValue("https://github.com/fixtures/stalled");
    await expect(dialog(page).getByRole("heading", { name: /Building your tour/ })).toHaveCount(0);
  });

  test("keyboard only: Ctrl K, type, Enter reaches the new tour", async ({ page, request }) => {
    await openTour(page, request, "fixtures/reading");
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.type("https://github.com/fixtures/valid");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/tour\/fixtures\/valid\//);
  });

  test("the bar's New analysis button also opens it from the not-found page", async ({ page }) => {
    await page.goto(`/tour/fixtures/valid/${"f".repeat(40)}`);
    await page.waitForLoadState("networkidle");
    await bar(page).getByRole("button", { name: "New analysis" }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByText("Your current tour stays one click away.")).toBeHidden();
  });
});

test.describe("below 640 px (seam 2)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("one 56 px bar with icon-only buttons that keep their names and 44 px targets; the commit moves to the meta line", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=2");
    const box = (await bar(page).boundingBox())!;
    expect(box.height).toBe(56);
    for (const name of ["Copy link", "New analysis"]) {
      const button = bar(page).getByRole("button", { name });
      await expect(button).toBeVisible();
      const size = (await button.boundingBox())!;
      expect(size.width).toBeGreaterThanOrEqual(44);
      expect(size.height).toBeGreaterThanOrEqual(44);
      // Icon only: the label is still there for assistive technology, but visually hidden (clipped to 1 px).
      const label = (await button.locator("span").first().boundingBox())!;
      expect(label.width).toBeLessThanOrEqual(1);
    }
    await expect(bar(page).getByRole("link", { name: "Guided tour, home" })).toHaveAttribute("href", "/");
    await expect(bar(page).getByRole("link", { name: "fixtures/valid" })).toBeVisible();
    await expect(bar(page).getByRole("link", { name: /^0123456, analysed at commit/ })).toBeHidden();
    await expect(page.getByRole("main").getByRole("link", { name: /^0123456, analysed at commit/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("the dialog is a card anchored to the top with a 12 px margin and a full-width button", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid");
    await bar(page).getByRole("button", { name: "New analysis" }).click();
    const card = (await dialog(page).boundingBox())!;
    expect(card.y).toBeLessThanOrEqual(13);
    expect(card.x).toBeGreaterThanOrEqual(15);
    expect(card.width).toBeGreaterThanOrEqual(390 - 33);
    const button = (await dialog(page).getByRole("button", { name: "Show me the tour" }).boundingBox())!;
    expect(button.width).toBeGreaterThan(card.width * 0.8);
  });
});

for (const viewport of [
  { name: "390 px", width: 390, height: 844 },
  { name: "1440 px", width: 1440, height: 900 },
]) {
  test.describe(`axe at ${viewport.name} (seam 2)`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("the bar on a tour page and the open dialog have no violations", async ({ page, request }) => {
      await openTour(page, request, "fixtures/reading", "?step=2");
      let results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
      await bar(page).getByRole("button", { name: "New analysis" }).click();
      await expect(dialog(page)).toBeVisible();
      results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });

    test("the open dialog showing a refusal has no violations", async ({ page, request }) => {
      await openTour(page, request, "fixtures/valid");
      await bar(page).getByRole("button", { name: "New analysis" }).click();
      await dialog(page).getByLabel("GitHub repository URL").fill("https://github.com/fixtures/python");
      await dialog(page).getByRole("button", { name: "Show me the tour" }).click();
      await expect(dialog(page).getByRole("alert")).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });

    test("the not-found page has no violations", async ({ page }) => {
      await page.goto(`/tour/fixtures/valid/${"f".repeat(40)}`);
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  });
}
