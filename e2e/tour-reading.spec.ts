import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const READING = `/tour/fixtures/reading/${SHA}`;
const LONG_STEP_PATH = "lib/a-long.ts";
const RICH_STEP_PATH = "lib/b-rich.tsx";

/** Runs one analysis so the tour is in the (in-memory) store, then opens it. */
async function openTour(page: Page, request: APIRequestContext, repo: string, query = "") {
  const response = await request.post("/api/analyses", { data: { url: `https://github.com/${repo}` } });
  expect(await response.text()).toContain('"type":"tour"');
  await page.goto(`/tour/${repo}/${SHA}${query}`);
}

const stepHeading = (page: Page) => page.getByRole("heading", { level: 1 });

/** WCAG relative luminance and contrast ratio, computed here from the rendered rgb values. */
function luminance([r, g, b]: number[]) {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
function contrast(a: number[], b: number[]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const rgb = (css: string) => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);

test.describe("reading a step (seam 2)", () => {
  test("a step shows its code as highlighted tokens with line numbers, and the GitHub link is pinned to the commit", async ({ page, request }) => {
    await openTour(page, request, "fixtures/reading", "?step=2");
    await expect(page.getByText("Step 2 of 6", { exact: true })).toBeVisible();
    await expect(stepHeading(page)).toHaveText(RICH_STEP_PATH);
    await expect(page.getByRole("link", { name: `View ${RICH_STEP_PATH} on GitHub (opens in a new tab)` })).toHaveAttribute(
      "href",
      `https://github.com/fixtures/reading/blob/${SHA}/${RICH_STEP_PATH}`,
    );
    const code = page.getByRole("region", { name: `Code of ${RICH_STEP_PATH}` });
    await expect(code.locator(".line")).toHaveCount(35);
    const colours = await code.locator(".line span").evaluateAll((spans) => new Set(spans.map((s) => getComputedStyle(s).color)).size);
    expect(colours).toBeGreaterThan(5);
    // Line numbers come from a CSS counter, so they are not part of the code text.
    const numbers = await code.locator(".line").evaluateAll((lines) => lines.slice(0, 3).map((l) => getComputedStyle(l, "::before").content));
    expect(numbers).toEqual(Array(3).fill("counter(line)"));
    await expect(code.locator("code")).not.toContainText("1// A comment");
    await expect(code.locator("code")).toContainText("// A comment about the store");
  });

  test("a file over 500 lines shows the first 500 and the truncation notice", async ({ page, request }) => {
    await openTour(page, request, "fixtures/reading", "?step=1");
    await expect(stepHeading(page)).toHaveText(LONG_STEP_PATH);
    const code = page.getByRole("region", { name: `Code of ${LONG_STEP_PATH}` });
    await expect(code.locator(".line")).toHaveCount(500);
    await expect(code.locator("code")).toContainText("export const v500 = 500;");
    await expect(code.locator("code")).not.toContainText("export const v501 = 501;");
    await expect(code.getByText("Showing the first 500 of 600 lines.")).toBeVisible();
    await expect(code.getByRole("link", { name: "View the full file on GitHub" })).toHaveAttribute(
      "href",
      `https://github.com/fixtures/reading/blob/${SHA}/${LONG_STEP_PATH}`,
    );
  });

  test("a file under the limit shows no truncation notice", async ({ page, request }) => {
    await openTour(page, request, "fixtures/reading", "?step=2");
    await expect(stepHeading(page)).toHaveText(RICH_STEP_PATH);
    await expect(page.getByText(/Showing the first/)).toHaveCount(0);
  });

  test("source text that looks like markup is shown as text in code tokens too, with no element injected (T4)", async ({ page, request }) => {
    const dialogs: string[] = [];
    page.on("dialog", (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await openTour(page, request, "fixtures/hostile-path", "?step=1");
    await expect(stepHeading(page)).toHaveText("src/<img src=x onerror=alert(1)>.ts");
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.locator("script:not([src])").filter({ hasText: "alert(1)" })).toHaveCount(0);
    expect(dialogs).toEqual([]);
  });

  test("every href on a reading page is the GitHub file, commit or repository, or internal", async ({ page, request }) => {
    await openTour(page, request, "fixtures/reading", "?step=1");
    const hrefs = await page.locator("a[href]").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
    for (const href of hrefs) {
      expect(href).toMatch(new RegExp(`^(/|#main|https://github\\.com/fixtures/reading(/blob/${SHA}/[^\\s]+|/commit/${SHA})?)$`));
    }
  });
});

test.describe("navigating (seam 2)", () => {
  test("Previous and Next buttons, the arrow keys and the stepper all move between steps and keep the URL in step", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid");
    await expect(stepHeading(page)).toHaveText("Overview of valid");
    await expect(page).toHaveURL(`/tour/fixtures/valid/${SHA}`);
    const historyLength = await page.evaluate(() => history.length);

    await page.getByRole("button", { name: "Start the tour" }).click();
    await expect(page.getByText("Step 1 of 6", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(`/tour/fixtures/valid/${SHA}?step=1`);

    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Step 2 of 6", { exact: true })).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Step 3 of 6", { exact: true })).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByText("Step 2 of 6", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: /^Step 5: / }).click();
    await expect(page.getByText("Step 5 of 6", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(`/tour/fixtures/valid/${SHA}?step=5`);
    await expect(page.getByRole("button", { name: /^Step 5: / })).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("button", { name: /^Step 2: .*, visited$/ })).toBeVisible();

    await page.getByRole("button", { name: "Tour overview" }).click();
    await expect(stepHeading(page)).toHaveText("Overview of valid");
    await expect(page).toHaveURL(`/tour/fixtures/valid/${SHA}`);
    // replaceState: no history entry per step, so Back leaves the tour.
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
  });

  test("the arrow keys are ignored inside the code region and inside the All steps dialog", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=2");
    await page.getByRole("region", { name: /^Code of / }).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByText("Step 2 of 6", { exact: true })).toBeVisible();

    // Back on the page body the shortcut works again.
    await stepHeading(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Step 3 of 6", { exact: true })).toBeVisible();
  });

  test("on the overview the left arrow does nothing, and on the last step the right arrow does nothing", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid");
    await page.keyboard.press("ArrowLeft");
    await expect(stepHeading(page)).toHaveText("Overview of valid");
    await page.goto(`/tour/fixtures/valid/${SHA}?step=6`);
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Step 6 of 6", { exact: true })).toBeVisible();
  });

  test("a shared link reopens the step, and the full commit SHA is in the commit badge's accessible name", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=3");
    await expect(page.getByText("Step 3 of 6", { exact: true })).toBeVisible();
    await expect(page).toHaveTitle(/^Step 3 of 6: .+ · fixtures\/valid/);
    const badge = page.getByRole("link", { name: `Analysed at commit ${SHA}. Opens the commit on GitHub.` });
    await expect(badge).toHaveText(SHA.slice(0, 7));
    await expect(badge).toHaveAttribute("href", `https://github.com/fixtures/valid/commit/${SHA}`);
  });

  test("an out-of-range or malformed step parameter falls back to the overview", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=99");
    await expect(stepHeading(page)).toHaveText("Overview of valid");
    await page.goto(`/tour/fixtures/valid/${SHA}?step=abc`);
    await expect(stepHeading(page)).toHaveText("Overview of valid");
    await page.goto(`/tour/fixtures/valid/${SHA}?step=0`);
    await expect(stepHeading(page)).toHaveText("Overview of valid");
  });

  test("Copy link puts the current URL on the clipboard and says so", async ({ page, request, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openTour(page, request, "fixtures/valid", "?step=2");
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("Link copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(`/tour/fixtures/valid/${SHA}?step=2`);
    await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible({ timeout: 5000 });
  });

  test("a step change is announced and the page title follows", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid");
    await page.getByRole("button", { name: "Start the tour" }).click();
    await expect(page.getByRole("status")).toHaveText(/^Step 1 of 6: (src|lib)\//);
    await expect(page).toHaveTitle(/^Step 1 of 6: (src|lib)\/.+ · fixtures\/valid/);
  });
});

test.describe("not found (seam 2)", () => {
  for (const path of [
    `/tour/fixtures/valid/${"f".repeat(40)}`,
    "/tour/fixtures/valid/not-a-sha",
    `/tour/fixtures/valid/${"A".repeat(40)}`,
    `/tour/..%2f/valid/${SHA}`,
    `/tour/fixtures/not%20a%20repo/${SHA}`,
  ]) {
    test(`${path} shows the not-found state`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "We couldn't find that tour" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Analyse a repository" })).toHaveAttribute("href", "/");
    });
  }
});

for (const viewport of [
  { name: "390 px", width: 390, height: 844 },
  { name: "1440 px", width: 1440, height: 900 },
]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(`${viewport.name}, ${scheme}`, () => {
      test.use({ viewport: { width: viewport.width, height: viewport.height }, colorScheme: scheme });

      test("axe finds no violations on the overview, a step and the last step", async ({ page, request }) => {
        await openTour(page, request, "fixtures/reading");
        for (const query of ["", "?step=1", "?step=2", "?step=6"]) {
          await page.goto(`${READING}${query}`);
          await expect(stepHeading(page)).toBeVisible();
          const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(results.violations, `${query || "overview"}: ${JSON.stringify(results.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)]))}`).toEqual([]);
        }
      });

      test("a keyboard-only walkthrough reaches every step", async ({ page, request }) => {
        await openTour(page, request, "fixtures/reading");
        const focused = () => page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
        const tabTo = async (name: string) => {
          for (let i = 0; i < 60; i++) {
            await page.keyboard.press("Tab");
            if ((await focused()) === name) return;
          }
          throw new Error(`Tab never reached "${name}"`);
        };
        await tabTo("Start the tour");
        await page.keyboard.press("Enter");
        for (let n = 1; n <= 6; n++) {
          await expect(page.getByText(`Step ${n} of 6`, { exact: true })).toBeVisible();
          // Focus moved to the step heading, so the next Tab goes into the content.
          await expect(stepHeading(page)).toBeFocused();
          // The code region is reachable and scrollable by keyboard.
          for (let i = 0; i < 10 && (await page.evaluate(() => document.activeElement?.getAttribute("role"))) !== "region"; i++) await page.keyboard.press("Tab");
          await expect(page.getByRole("region", { name: /^Code of / })).toBeFocused();
          if (n < 6) {
            await tabTo("Next");
            await page.keyboard.press("Enter");
          } else {
            await tabTo("Finish");
            await page.keyboard.press("Enter");
          }
        }
        await expect(stepHeading(page)).toHaveText("Overview of reading");
      });

      test("the focused control is never hidden under the sticky bars", async ({ page, request }) => {
        await openTour(page, request, "fixtures/reading", "?step=2");
        for (let i = 0; i < 30; i++) {
          await page.keyboard.press("Tab");
          const hidden = await page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null;
            if (!el || el === document.body) return "";
            const box = el.getBoundingClientRect();
            const probe = document.elementFromPoint(box.left + box.width / 2, Math.min(Math.max(box.top + box.height / 2, 0), innerHeight - 1));
            return probe !== null && !el.contains(probe) && !probe.contains(el) ? `${el.outerHTML.slice(0, 80)} covered by ${probe.outerHTML.slice(0, 80)}` : "";
          });
          expect(hidden).toBe("");
        }
      });

      test("token colours on the code background reach 4.5:1 (fixture file)", async ({ page, request }) => {
        await openTour(page, request, "fixtures/reading", "?step=2");
        const code = page.getByRole("region", { name: `Code of ${RICH_STEP_PATH}` });
        await expect(code.locator(".line")).toHaveCount(35);
        const { background, colours } = await code.evaluate((region) => {
          const spans = [...region.querySelectorAll(".line span")];
          return {
            background: getComputedStyle(region).backgroundColor,
            colours: [...new Set(spans.map((s) => getComputedStyle(s).color))],
          };
        });
        expect(colours.length).toBeGreaterThan(5);
        const failing = colours.filter((c) => contrast(rgb(c), rgb(background)) < 4.5).map((c) => `${c} ${contrast(rgb(c), rgb(background)).toFixed(2)}`);
        expect(failing, `background ${background}`).toEqual([]);
      });
    });
  }
}

test.describe("All steps sheet at 390 px (seam 2)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("opens a dialog listing every step, selects one, and Escape returns focus to the trigger", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=1");
    await expect(page.getByRole("navigation", { name: "Tour steps" }).getByRole("button", { name: /^Step 2: / })).toBeHidden();
    const trigger = page.getByRole("button", { name: "All steps" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "All steps" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button")).toHaveCount(8); // Close, overview, 6 steps
    // Arrow keys inside the dialog do not change the step.
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Step 1 of 6", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await dialog.getByRole("button", { name: /^Step 4: / }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Step 4 of 6", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(`/tour/fixtures/valid/${SHA}?step=4`);
  });

  test("the numbered stepper is hidden and the Previous/Next bar is pinned to the bottom of the viewport", async ({ page, request }) => {
    await openTour(page, request, "fixtures/valid", "?step=2");
    const next = page.getByRole("button", { name: "Next" });
    const box = await next.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeGreaterThan(844 - 80);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe("layout at 1440 px (seam 2)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the explanation sits beside the code, with the code pane in view while the page scrolls", async ({ page, request }) => {
    await openTour(page, request, "fixtures/reading", "?step=2");
    const heading = await stepHeading(page).boundingBox();
    const code = await page.getByRole("region", { name: `Code of ${RICH_STEP_PATH}` }).boundingBox();
    expect(code!.x).toBeGreaterThan(heading!.x + 300);
    expect(Math.abs(code!.y - heading!.y)).toBeLessThan(200);
    await expect(page.getByText("Tip: use the left and right arrow keys to move between steps.")).toBeVisible();
  });
});
