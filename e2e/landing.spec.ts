import { expect, test } from "@playwright/test";

test.describe("landing form (seam 2)", () => {
  test("an invalid URL shows the inline error tied to the field, focus on the field, value kept", async ({ page }) => {
    await page.goto("/");
    const field = page.getByLabel("GitHub repository URL");
    const bad = "https://github.com.evil.example/owner/repo";
    await field.fill(bad);
    await page.getByRole("button", { name: "Show me the tour" }).click();

    const heading = page.getByText("That doesn't look like a GitHub repository URL");
    await expect(heading).toBeVisible();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(bad);
    await expect(field).toHaveAttribute("aria-invalid", "true");

    const describedBy = (await field.getAttribute("aria-describedby")) ?? "";
    const errorId = describedBy.split(" ").find((id) => id.endsWith("error"));
    expect(errorId).toBeTruthy();
    await expect(page.locator(`#${errorId}`)).toContainText("That doesn't look like a GitHub repository URL");
  });

  test("a tour the validator rejects ends in the failure message with a request id", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("GitHub repository URL").fill("https://github.com/fixtures/bad-model");
    await page.getByRole("button", { name: "Show me the tour" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Something went wrong while building the tour" })).toBeVisible();
    await expect(page.getByText(/Request id:/)).toBeVisible();
    await expect(page.getByLabel("GitHub repository URL")).toHaveValue("https://github.com/fixtures/bad-model");
  });

  for (const [repo, heading, body] of [
    ["fixtures/private", "We can't see that repository", /private, or it doesn't exist/],
    ["fixtures/missing", "We can't see that repository", /private, or it doesn't exist/],
    ["fixtures/python", "This isn't a TypeScript or JavaScript project", /Other languages are planned/],
    ["fixtures/no-roots", "We couldn't find the code", /no src\/, app\/ or lib\/ folder/],
    ["fixtures/too-many", "This repository is too large for now", /It has 201 source files/],
    ["fixtures/too-big", "This repository is too large for now", /bigger than we can read/],
  ] as const) {
    test(`${repo} shows its own refusal, keeps the URL and focuses the alert heading`, async ({ page }) => {
      await page.goto("/");
      const field = page.getByLabel("GitHub repository URL");
      await field.fill(`https://github.com/${repo}`);
      await page.getByRole("button", { name: "Show me the tour" }).click();
      const alert = page.getByRole("alert").filter({ hasText: heading });
      await expect(alert).toBeVisible();
      await expect(alert.getByRole("heading", { name: heading })).toBeFocused();
      await expect(alert).toContainText(body);
      await expect(field).toHaveValue(`https://github.com/${repo}`);
      await page.getByRole("button", { name: "Edit URL" }).click();
      await expect(field).toBeFocused();
    });
  }
});

test.describe("security headers (seam 2, T8)", () => {
  test("every response carries the CSP with a nonce and the other headers, with no CSP violation", async ({ page }) => {
    const consoleMessages: string[] = [];
    const violations: string[] = [];
    page.on("console", (m) => consoleMessages.push(m.text()));
    // Report violations through a binding: page.evaluate itself needs eval and would trip the CSP.
    await page.exposeFunction("reportCspViolation", (v: string) => violations.push(v));
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        (window as unknown as { reportCspViolation: (v: string) => void }).reportCspViolation(
          `${e.violatedDirective} ${e.blockedURI}`,
        );
      });
    });

    const response = await page.goto("/");
    const headers = response!.headers();
    const csp = headers["content-security-policy"];
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+'/);
    for (const directive of [
      "default-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ]) {
      expect(csp).toContain(directive);
    }
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toBe("camera=(), microphone=(), geolocation=(), browsing-topics=()");

    // Exercise hydration and a fetch so blocked scripts or connections would surface.
    await page.getByLabel("GitHub repository URL").fill("nope");
    await page.getByRole("button", { name: "Show me the tour" }).click();
    await expect(page.getByText("That doesn't look like a GitHub repository URL")).toBeVisible();

    expect(violations).toEqual([]);
    expect(consoleMessages.filter((m) => /content security policy/i.test(m))).toEqual([]);
  });

  test("the nonce changes on every request", async ({ request }) => {
    const nonce = async () => (await request.get("/")).headers()["content-security-policy"].match(/nonce-([^']+)/)![1];
    expect(await nonce()).not.toBe(await nonce());
  });
});
