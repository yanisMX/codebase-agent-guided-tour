import { expect, test, type Page } from "@playwright/test";

/** Design v2: one dark theme, whatever the system says (AC15, stories 27 and 28). */
for (const scheme of ["light", "dark", "no-preference"] as const) {
  test.describe(`system preference: ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test("the landing renders the dark tokens and Geist", async ({ page }) => {
      await page.goto("/");
      const style = await page.evaluate(() => ({
        bg: getComputedStyle(document.documentElement).backgroundColor,
        scheme: getComputedStyle(document.documentElement).colorScheme,
        h1: getComputedStyle(document.querySelector("h1")!).color,
        font: getComputedStyle(document.body).fontFamily,
        code: getComputedStyle(document.querySelector('[aria-label="Code of src/vanilla.ts"]')!).backgroundColor,
      }));
      expect(style.bg).toBe("rgb(6, 7, 11)");
      expect(style.scheme).toBe("dark");
      expect(style.h1).toBe("rgb(242, 244, 250)");
      expect(style.font).toContain("Geist");
      expect(style.code).toBe("rgb(10, 12, 18)");
    });
  });
}

test.describe("no light branch is shipped", () => {
  test("no stylesheet carries a prefers-color-scheme rule, and no theme toggle exists", async ({ page, request }) => {
    await page.goto("/");
    const hrefs = await page.evaluate(() => [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => (l as HTMLLinkElement).href));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(await (await request.get(href)).text()).not.toContain("prefers-color-scheme");
    await expect(page.getByRole("button", { name: /theme|dark mode|light mode/i })).toHaveCount(0);
  });

  test("fonts are self-hosted: every font file is served from this origin", async ({ page }) => {
    const fonts: string[] = [];
    page.on("response", (r) => {
      if (r.request().resourceType() === "font") fonts.push(r.url());
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    expect(fonts.length).toBeGreaterThan(0);
    for (const url of fonts) expect(new URL(url).origin).toBe(new URL(page.url()).origin);
  });
});

test.describe("code highlighting uses the single catppuccin-mocha theme", () => {
  test("the default text colour of the example step is catppuccin-mocha's #CDD6F4", async ({ page }) => {
    await page.goto("/");
    const colours = await page
      .getByRole("region", { name: "Code of src/vanilla.ts" })
      .locator(".line span")
      .evaluateAll((spans) => [...new Set(spans.map((s) => getComputedStyle(s).color))]);
    expect(colours).toContain("rgb(205, 214, 244)");
  });
});

test.describe("gradient headline text (design.md, Open question 7)", () => {
  const headlineSpan = (page: Page) =>
    page
      .getByRole("heading", { level: 1 })
      .locator("span")
      .evaluate((el) => {
        const style = getComputedStyle(el);
        return { fill: style.webkitTextFillColor, image: style.backgroundImage };
      });

  test("is clipped gradient text normally", async ({ page }) => {
    await page.goto("/");
    const style = await headlineSpan(page);
    expect(style.image).toContain("linear-gradient");
    expect(style.fill).toBe("rgba(0, 0, 0, 0)");
  });

  test.describe("forced colors", () => {
    test.use({ forcedColors: "active" });
    test("falls back to a system colour and drops the gradient, so the text stays visible", async ({ page }) => {
      await page.goto("/");
      const style = await headlineSpan(page);
      expect(style.image).toBe("none");
      expect(style.fill).not.toBe("rgba(0, 0, 0, 0)");
    });
  });
});

test.describe("motion has a fallback and no ambient loop runs longer than 5 s (WCAG 2.2.2)", () => {
  test.describe("no preference", () => {
    test.use({ reducedMotion: "no-preference" });
    test("every animation on the landing and on a tour page is finite and at most 5 s", async ({ page, request }) => {
      const finite = () =>
        page.evaluate(() =>
          document.getAnimations().every((a) => {
            const timing = a.effect!.getComputedTiming();
            return Number.isFinite(timing.iterations as number) && (timing.endTime as number) <= 5000;
          }),
        );
      await page.goto("/");
      expect(await finite()).toBe(true);
      await request.post("/api/analyses", { data: { url: "https://github.com/fixtures/valid" } });
      await page.goto("/tour/fixtures/valid/0123456789abcdef0123456789abcdef01234567");
      expect(await finite()).toBe(true);
    });
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("nothing animates or transitions on the landing", async ({ page }) => {
      await page.goto("/");
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      const transitions = await page.evaluate(() =>
        [...document.querySelectorAll("a, button, li")].map((el) => getComputedStyle(el).transitionDuration).filter((d) => d !== "0s"),
      );
      expect(transitions).toEqual([]);
    });
  });
});
