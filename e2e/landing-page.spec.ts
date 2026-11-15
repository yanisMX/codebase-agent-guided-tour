import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const VIEWPORTS = [
  { name: "390 px", width: 390, height: 844 },
  { name: "768 px", width: 768, height: 1024 },
  { name: "1440 px", width: 1440, height: 900 },
];

test.describe("landing content and layout (seam 2)", () => {
  for (const viewport of VIEWPORTS) {
    test.describe(viewport.name, () => {
      test.use({ viewport: { width: viewport.width, height: viewport.height } });

      test("says what it does and for whom above the fold, with the field and the action", async ({ page }) => {
        await page.goto("/");
        const inFold = async (locator: Locator) => {
          await expect(locator).toBeVisible();
          const box = (await locator.boundingBox())!;
          expect(box.y).toBeGreaterThanOrEqual(0);
          expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        };
        await inFold(page.getByRole("heading", { level: 1, name: "Know where to start reading any TypeScript repo." }));
        await inFold(page.getByText("Paste a public GitHub repository. Get a guided tour of 5 to 10 files"));
        await inFold(page.getByLabel("GitHub repository URL"));
        await inFold(page.getByRole("button", { name: "Show me the tour" }));
      });

      test("reflows without horizontal page scroll", async ({ page }) => {
        await page.goto("/");
        const [scrollWidth, clientWidth] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.clientWidth,
        ]);
        expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      });
    });
  }

  test("has the landmarks, one h1, the proof step, the limits, the four stages and the data note", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText(
      "Code is analysed with Claude. Tours are cached per commit. No account, no personal data stored.",
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

    // Proof: one tour step, static, with the tour page's markup.
    const proof = page.getByRole("region", { name: "An example tour step" });
    await expect(proof.getByRole("heading", { name: "src/vanilla.ts" })).toBeVisible();
    await expect(proof.getByRole("heading", { name: "Role in the project" })).toBeVisible();
    await expect(proof.getByRole("heading", { name: "Why read it now" })).toBeVisible();
    const code = proof.getByRole("region", { name: "Code of src/vanilla.ts" });
    await expect(code).toHaveAttribute("tabindex", "0");
    await expect(code).toContainText("createStore");
    // Highlighted on the server by Shiki (the real CodePane): coloured token spans.
    expect(await code.locator(".tok").count()).toBeGreaterThan(20);
    await expect(page.locator("img")).toHaveCount(0);

    // Limits, stated plainly.
    const limits = page.getByRole("region", { name: "What it can read" });
    await expect(limits).toContainText("Public repositories only");
    await expect(limits).toContainText("TypeScript or JavaScript");
    await expect(limits).toContainText("200 source files");

    // The four real stages, in order.
    const stages = page.getByRole("region", { name: "How it works" }).getByRole("listitem");
    await expect(stages).toHaveText([/Download/, /Read the structure/, /Summarise files/, /Compose the tour/]);
  });

  test("Try an example fills the field with the evaluation repository, focuses it and does not submit", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto("/");
    await page.getByRole("button", { name: "Try an example: pmndrs/zustand" }).click();
    const field = page.getByLabel("GitHub repository URL");
    await expect(field).toHaveValue("https://github.com/pmndrs/zustand");
    await expect(field).toBeFocused();
    await page.waitForTimeout(300);
    expect(requests.filter((u) => u.includes("/api/analyses"))).toEqual([]);
    await expect(page.getByRole("button", { name: "Show me the tour" })).toBeEnabled();
  });

  test("keyboard only: skip link, field, then Enter submits", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("GitHub repository URL")).toBeFocused();
    await page.keyboard.type("https://github.com/fixtures/valid");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/tour\/fixtures\/valid\//);
  });

  test("keyboard only: Tab reaches the example button and Space fills the field", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab"); // skip link
    await page.keyboard.press("Tab"); // field
    await page.keyboard.press("Tab"); // submit
    await page.keyboard.press("Tab"); // example
    await expect(page.getByRole("button", { name: "Try an example: pmndrs/zustand" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByLabel("GitHub repository URL")).toHaveValue("https://github.com/pmndrs/zustand");
  });
});

test.describe("light and dark follow the system (seam 2)", () => {
  for (const [scheme, bg, fg] of [
    ["light", "rgb(255, 255, 255)", "rgb(10, 10, 10)"],
    ["dark", "rgb(10, 10, 10)", "rgb(250, 250, 250)"],
  ] as const) {
    test.describe(scheme, () => {
      test.use({ colorScheme: scheme });
      test("page background and headline come from the tokens", async ({ page }) => {
        await page.goto("/");
        const colors = await page.evaluate(() => ({
          bg: getComputedStyle(document.documentElement).backgroundColor,
          h1: getComputedStyle(document.querySelector("h1")!).color,
        }));
        expect(colors).toEqual({ bg, h1: fg });
      });
    });
  }
});

test.describe("motion (seam 2, AC 15)", () => {
  const entering = (page: Page) =>
    page.evaluate(() => [...document.querySelectorAll("[data-enter]")].map((el) => getComputedStyle(el).animationName));

  test.describe("no preference", () => {
    test.use({ reducedMotion: "no-preference" });
    test("the hero enters with an animation", async ({ page }) => {
      await page.goto("/");
      const names = await entering(page);
      expect(names.length).toBeGreaterThan(0);
      expect(names.every((n) => n !== "none")).toBe(true);
    });
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("nothing in the hero animates", async ({ page }) => {
      await page.goto("/");
      const names = await entering(page);
      expect(names.length).toBeGreaterThan(0);
      expect(names.every((n) => n === "none")).toBe(true);
    });
  });
});

test.describe("CSP (seam 2, T8)", () => {
  test("the landing, with the example link used, raises no CSP violation", async ({ page }) => {
    const messages: string[] = [];
    const violations: string[] = [];
    page.on("console", (m) => messages.push(m.text()));
    await page.exposeFunction("reportCspViolation", (v: string) => violations.push(v));
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        (window as unknown as { reportCspViolation: (v: string) => void }).reportCspViolation(
          `${e.violatedDirective} ${e.blockedURI}`,
        );
      });
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Try an example: pmndrs/zustand" }).click();
    await page.waitForLoadState("networkidle");
    expect(violations).toEqual([]);
    expect(messages.filter((m) => /content security policy/i.test(m))).toEqual([]);
  });
});

for (const viewport of VIEWPORTS.filter((v) => v.width !== 768)) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(`axe at ${viewport.name}, ${scheme} (seam 2)`, () => {
      test.use({ viewport: { width: viewport.width, height: viewport.height }, colorScheme: scheme });

      test("the whole landing has no violations, contrast included", async ({ page }) => {
        await page.goto("/");
        // The hero entrance fades in; measure contrast on the settled page.
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    });
  }
}
