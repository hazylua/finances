import { expect, test } from "@playwright/test";

test("home page renders", async ({ page }) => {
  await page.goto("/finances/");

  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
});

test("pages load SELF Web", async ({ page }) => {
  await page.goto("/finances/");

  const ground = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim(),
  );
  const family = await page.locator("body").evaluate((el) => getComputedStyle(el).fontFamily);

  expect(ground).not.toBe("");
  expect(family).toContain("IBM Plex Sans");
});
