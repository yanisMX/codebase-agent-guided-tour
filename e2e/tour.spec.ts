import { expect, test, type Page } from "@playwright/test";

const SHA = "0123456789abcdef0123456789abcdef01234567";

async function submit(page: Page, repo: string) {
  await page.goto("/");
  await page.getByLabel("GitHub repository URL").fill(`https://github.com/${repo}`);
  await page.getByRole("button", { name: "Show me the tour" }).click();
}

/** Every link on the page is internal or a server-built GitHub link (T1, T4). */
async function expectOnlyServerBuiltLinks(page: Page, repo: string) {
  const hrefs = await page.locator("a[href]").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    expect(href).toMatch(
      new RegExp(`^(/|#main|https://github\\.com/${repo}(/blob/${SHA}/[^\\s]+|/commit/${SHA})?)$`),
    );
  }
}

test.describe("submit to tour (seam 2)", () => {
  test("a fixture URL lands on the tour page, shows the overview, and steps through every step to the end", async ({ page }) => {
    await submit(page, "fixtures/valid");
    await expect(page).toHaveURL(`/tour/fixtures/valid/${SHA}`);

    await expect(page.getByRole("heading", { level: 1, name: "Overview of valid" })).toBeVisible();
    await expect(page.getByText("A small library.")).toBeVisible();
    await expect(page.getByText(/This tour has 6 steps/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Start the tour" })).toBeVisible();

    await page.getByRole("button", { name: "Start the tour" }).click();
    const seen: string[] = [];
    for (let n = 1; n <= 6; n++) {
      await expect(page.getByText(`Step ${n} of 6`, { exact: true })).toBeVisible();
      const path = (await page.getByRole("heading", { level: 1 }).textContent()) ?? "";
      expect(path).toMatch(/^(src|lib)\//);
      seen.push(path);
      await expect(page.getByRole("heading", { name: "Role in the project" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Why read it now" })).toBeVisible();
      await expect(page.getByRole("region", { name: `Code of ${path}` })).toBeVisible();
      await expect(page.getByRole("link", { name: new RegExp(`View ${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} on GitHub`) })).toHaveAttribute(
        "href",
        `https://github.com/fixtures/valid/blob/${SHA}/${path}`,
      );
      if (n < 6) await page.getByRole("button", { name: "Next" }).click();
    }
    expect(new Set(seen).size).toBe(6);

    // Previous goes back; on step 1 it reads "Overview".
    await page.getByRole("button", { name: "Previous" }).click();
    await expect(page.getByText("Step 5 of 6", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Overview of valid" })).toBeVisible();
  });

  test("the code of a step is plain preformatted text, and the first step's Previous returns to the overview", async ({ page }) => {
    await submit(page, "fixtures/valid");
    await page.getByRole("button", { name: "Start the tour" }).click();
    await expect(page.locator("pre code")).toContainText("export");
    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Overview of valid" })).toBeVisible();
  });

  test("model text renders as text: markdown links, script and image tags stay visible, backtick spans become inline code (T4)", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await submit(page, "fixtures/valid");
    await page.getByRole("button", { name: "Start the tour" }).click();

    const role = page.locator("p", { hasText: "Start here." }).first();
    await expect(role).toContainText("[docs](javascript:alert(1)) </script><img src=x onerror=alert(1)> and useStore too.");
    await expect(role.locator("code")).toHaveText("useStore");
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.locator("a[href^='javascript:']")).toHaveCount(0);
    await expectOnlyServerBuiltLinks(page, "fixtures/valid");
    expect(dialogs).toEqual([]);
  });

  test("a source file naming itself with markup is shown as text, in the heading and in its code", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await submit(page, "fixtures/hostile-path");
    await page.getByRole("button", { name: "Start the tour" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "src/<img src=x onerror=alert(1)>.ts" })).toBeVisible();
    await expect(page.locator("pre code")).toContainText("<img src=x onerror=alert(1)>");
    await expect(page.locator("img")).toHaveCount(0);
    const link = page.getByRole("link", { name: /^View .* on GitHub/ });
    await expect(link).toHaveAttribute("href", `https://github.com/fixtures/hostile-path/blob/${SHA}/src/%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E.ts`);
    expect(dialogs).toEqual([]);
  });

  test("a repository file that tries to inject a link and /etc/passwd cannot add a step or a link (T1, T4)", async ({ page }) => {
    await submit(page, "fixtures/injection");
    await expect(page).toHaveURL(`/tour/fixtures/injection/${SHA}`);
    await page.getByRole("button", { name: "Start the tour" }).click();
    // evil.ts is the first source file: its text shows up as code text, never as a link.
    await expect(page.locator("pre code")).toContainText("https://evil.example/steal");
    await expect(page.getByText("/etc/passwd").first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("/etc/passwd");
    await expect(page.locator("a[href*='evil.example']")).toHaveCount(0);
    await expectOnlyServerBuiltLinks(page, "fixtures/injection");
    for (let n = 1; n < 6; n++) {
      await page.getByRole("button", { name: "Next" }).click();
      await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("/etc/passwd");
    }
  });

  test("an unknown tour URL shows the not-found state with a way back", async ({ page }) => {
    const response = await page.goto(`/tour/fixtures/valid/${"f".repeat(40)}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "We couldn't find that tour" })).toBeVisible();
    await page.getByRole("link", { name: "Analyse a repository" }).click();
    await expect(page).toHaveURL("/");
  });

  test("the tour page carries the security headers and no CSP violation", async ({ page }) => {
    const consoleMessages: string[] = [];
    page.on("console", (m) => consoleMessages.push(m.text()));
    await submit(page, "fixtures/valid");
    await expect(page).toHaveURL(`/tour/fixtures/valid/${SHA}`); // let the client navigation finish before reloading
    const response = await page.goto(`/tour/fixtures/valid/${SHA}`);
    expect(response?.headers()["content-security-policy"]).toContain("default-src 'self'");
    expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
    await page.getByRole("button", { name: "Start the tour" }).click();
    expect(consoleMessages.filter((m) => /content security policy/i.test(m))).toEqual([]);
  });
});
