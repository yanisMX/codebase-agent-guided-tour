import { expect, test, type Page } from "@playwright/test";

/** Ticket 14: the Split hero (design v2). Seam 2: the built page in a real browser. */

const EXAMPLE = (page: Page) => page.getByRole("region", { name: "An example tour step" });
const FIELD = (page: Page) => page.getByLabel("GitHub repository URL");

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
};

test.describe("1440 x 900: the hero fits one screen", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("headline, field, button, helper text, example link and the example step are all above the fold", async ({ page }) => {
    await page.goto("/");
    for (const locator of [
      page.getByRole("heading", { level: 1 }),
      FIELD(page),
      page.getByRole("button", { name: "Show me the tour" }),
      page.locator("#repo-url-help"),
      page.getByRole("button", { name: "Try an example: pmndrs/zustand" }),
      EXAMPLE(page),
    ]) {
      await expect(locator).toBeVisible();
      const box = (await locator.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(900);
    }
  });

  test("copy sits left, the example step right, side by side with equal outer edges", async ({ page }) => {
    await page.goto("/");
    const h1 = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    const example = (await EXAMPLE(page).boundingBox())!;
    expect(example.x).toBeGreaterThan(h1.x + h1.width - 1);
    // The container's 80 px margin on both sides (1440 - 2 * 80 = 1280).
    expect(h1.x).toBeCloseTo(80, 0);
    expect(example.x + example.width).toBeLessThanOrEqual(1360);
  });

  test("an eyebrow pill, then a gradient headline, with the layered frame behind the step", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("No account, public repositories")).toBeVisible();
    await expect(page.getByText("Free", { exact: true })).toBeVisible();
    // The header row of the app-frame and two faded copies stacked behind it (decoration, hidden from assistive tech).
    await expect(EXAMPLE(page).getByText("Step 2 of 8")).toBeVisible();
    await expect(page.locator("[data-frame-back]")).toHaveCount(2);
    for (const back of await page.locator("[data-frame-back]").all()) await expect(back).toHaveAttribute("aria-hidden", "true");
  });

  test("the example is the real tour step: Shiki tokens in a labelled code region, no image", async ({ page }) => {
    await page.goto("/");
    const code = EXAMPLE(page).getByRole("region", { name: "Code of src/vanilla.ts" });
    await expect(code).toContainText("createStore");
    expect(await code.locator(".line span").count()).toBeGreaterThan(20);
    await expect(page.locator("img")).toHaveCount(0);
  });
});

test.describe("390 x 844: stacked, the field first", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("no horizontal scroll, and the field comes before the example", async ({ page }) => {
    await page.goto("/");
    const [scrollWidth, clientWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    const field = (await FIELD(page).boundingBox())!;
    const example = (await EXAMPLE(page).boundingBox())!;
    expect(example.y).toBeGreaterThan(field.y + field.height);
    expect(example.x).toBeGreaterThanOrEqual(0);
    expect(example.x + example.width).toBeLessThanOrEqual(390);
  });

  test("the stacked decoration is not shown on a phone", async ({ page }) => {
    await page.goto("/");
    for (const back of await page.locator("[data-frame-back]").all()) await expect(back).toBeHidden();
  });

  test("320 px wide: still no horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    const [scrollWidth, clientWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

test.describe("light behind the text (design.md glow rule)", () => {
  test("every glow layer stays under its opacity cap", async ({ page }) => {
    await page.goto("/");
    const opacities = await page.locator("[data-glow]").evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).opacity)));
    expect(opacities.length).toBeGreaterThan(0);
    for (const o of opacities) expect(o).toBeLessThanOrEqual(0.3);
  });

  test("hero text over the glow uses foreground, muted-hero or primary, never muted-foreground", async ({ page }) => {
    await page.goto("/");
    const allowed = new Set([rgb("#f2f4fa"), rgb("#bcc1d1"), rgb("#a5b4fc"), rgb("#0a0b12")]);
    const colours = await page.locator("[data-hero] :is(p, label, a, button, h1, code, strong, b)").evaluateAll((els) =>
      els
        .filter((el) => !el.closest("[role=region]") && !el.closest("[data-frame-back]"))
        .map((el) => ({ text: (el.textContent ?? "").trim().slice(0, 30), color: getComputedStyle(el).color, fill: getComputedStyle(el).webkitTextFillColor })),
    );
    expect(colours.length).toBeGreaterThan(5);
    for (const c of colours) {
      // The gradient span is clipped text (transparent fill); its lightest stops pass in design.md.
      if (c.fill === "rgba(0, 0, 0, 0)") continue;
      expect(allowed.has(c.color), `${c.text}: ${c.color}`).toBe(true);
    }
  });
});

test.describe("motion", () => {
  test.describe("normal", () => {
    test.use({ reducedMotion: "no-preference" });

    test("the entrance is movement only: 14 px rise, 90 ms stagger, no opacity change", async ({ page }) => {
      await page.goto("/");
      const frames = await page.evaluate(() =>
        [...document.querySelectorAll("[data-hero] [data-enter]")].map((el) => {
          const a = el.getAnimations()[0];
          const keyframes = a ? (a.effect as KeyframeEffect).getKeyframes() : [];
          return { delay: a ? Number(a.effect!.getTiming().delay) : -1, props: keyframes.flatMap((k) => Object.keys(k)).filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k)) };
        }),
      );
      expect(frames.length).toBeGreaterThanOrEqual(4);
      for (const f of frames) expect(f.props.every((p) => p === "transform")).toBe(true);
      const delays = frames.map((f) => f.delay);
      expect(delays).toEqual([...delays].sort((a, b) => a - b));
      expect(delays[1] - delays[0]).toBe(90);
    });

    test("the frame border sweeps once and the glow breathes, both ending within 5 s", async ({ page }) => {
      await page.goto("/");
      const timing = await page.evaluate(() =>
        ["[data-frame-ring]", "[data-glow]"].map((sel) => {
          const a = document.querySelector(sel)!.getAnimations()[0];
          const t = a.effect!.getComputedTiming();
          return { iterations: t.iterations, end: t.endTime };
        }),
      );
      expect(timing[0].iterations).toBe(1);
      for (const t of timing) expect(t.end as number).toBeLessThanOrEqual(5000);
    });

    test("a card lifts 2 px on hover", async ({ page }) => {
      await page.goto("/");
      const card = page.getByRole("region", { name: "How it works" }).getByRole("listitem").first();
      await card.scrollIntoViewIfNeeded();
      await card.hover();
      await expect.poll(() => card.evaluate((el) => getComputedStyle(el).translate)).toBe("0px -2px");
    });
  });

  test.describe("reduced", () => {
    test.use({ reducedMotion: "reduce" });

    test("no entrance, no sweep, no glow animation, no loops", async ({ page }) => {
      await page.goto("/");
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      const final = await page.evaluate(() => getComputedStyle(document.querySelector("[data-frame-ring]")!).animationName);
      expect(final).toBe("none");
    });
  });
});
