import { expect, test, type Page } from "@playwright/test";

import { openFilter } from "./filters";
import { E2E_PASSWORD } from "./secrets";

const signedOut = { cookies: [], origins: [] };

async function signIn(page: Page, password = E2E_PASSWORD) {
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("signed out", () => {
  test.use({ storageState: signedOut });

  test("a page sends you to sign in, and back to it afterwards", async ({ page }) => {
    await page.goto("/finances/transactions?kind=transfer");

    await expect(page).toHaveURL(/\/login\?next=%2Ftransactions%3Fkind%3Dtransfer$/);
    await signIn(page);

    await expect(page).toHaveURL(/\/transactions\?kind=transfer$/);
    await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
  });

  test("a wrong password is refused", async ({ page }) => {
    await page.goto("/finances/login");

    await signIn(page, "not the e2e passphrase");

    await expect(page.getByRole("alert")).toHaveText("Wrong password");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("Actions answer 401 without a session", async ({ request }) => {
    const response = await request.post("/finances/_actions/reports.cashFlow", {
      data: {},
      headers: { Accept: "application/json" },
    });

    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({ type: "AstroActionError", code: "UNAUTHORIZED" });
  });

  test("a sign-in form posted from another site is refused", async ({ request }) => {
    const response = await request.post("/finances/login", {
      form: { password: E2E_PASSWORD },
      headers: { Origin: "https://evil.example" },
      maxRedirects: 0,
    });

    expect(response.status()).toBe(403);
    expect(response.headers()["set-cookie"]).toBeUndefined();
  });

  test("signing out ends the session", async ({ page }) => {
    await page.goto("/finances/login");
    await signIn(page);
    await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/finances/");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("a session that ends while a page is open sends you to sign in", async ({
    page,
    context,
  }) => {
    await page.goto("/finances/login?next=%2Ftransactions");
    await signIn(page);
    await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
    await expect(page.locator("astro-island[ssr]")).toHaveCount(0);

    await openFilter(page, "kinds");
    await context.clearCookies();
    await page.getByRole("checkbox", { name: "Transfer", exact: true }).click();

    await expect(page).toHaveURL(/\/login\?next=%2Ftransactions%3Fkind%3Dtransfer$/);
  });
});

test("pages carry the security headers and a script policy", async ({ page }) => {
  const response = await page.goto("/finances/");
  const headers = response?.headers() ?? {};

  expect(headers["content-security-policy"]).toMatch(/script-src 'self' 'sha256-/);
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["cache-control"]).toBe("no-store");
});

test("the sign-in page skips the form when already signed in", async ({ page }) => {
  await page.goto("/finances/login?next=%2Freports");

  await expect(page).toHaveURL(/\/reports$/);
});

test("every page runs under the policy without console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  for (const path of [
    "/",
    "/transactions",
    "/reports",
    "/reports/custom?group=month",
    "/reports/recurring",
    "/settings",
  ]) {
    await page.goto(`/finances${path}`);
    await page.waitForLoadState("networkidle");
    const chart = page.locator("[data-chart-hit]").first();
    if ((await chart.count()) > 0) {
      await chart.hover();
    }
  }

  expect(errors).toEqual([]);
});

test("refuses a sign-in body over the size limit, even with the right password", async ({
  request,
  baseURL,
}) => {
  const response = await request.post("/finances/login", {
    headers: { Origin: baseURL ?? "" },
    form: { password: E2E_PASSWORD, padding: "x".repeat(2 * 1024 * 1024) },
    maxRedirects: 0,
  });

  expect(response.status()).toBe(400);
  expect(response.headers()["set-cookie"]).toBeUndefined();
});
