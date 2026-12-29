import { expect, test } from "@playwright/test";

import { openFilter } from "./filters";

test("a custom report compares December with November and regroups by month", async ({ page }) => {
  await page.goto("/finances/reports/custom?from=2026-12-01&to=2026-12-31&compare=previous-period");
  const totals = page.locator("[data-custom-report-totals]");

  await expect(
    totals.locator("[data-period=current] [data-scope=stat][data-part=value]"),
  ).toHaveText("R$ 67,90");
  await expect(
    totals.locator("[data-period=previous] [data-scope=stat][data-part=value]"),
  ).toHaveText("R$ 2.944,74");
  await expect(totals.locator("[data-scope=delta][data-part=value]")).toHaveText(
    "-R$ 2.876,84 (-98%)",
  );
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);

  await page.getByRole("combobox", { name: "Group by" }).selectOption("month");

  await expect(page).toHaveURL(
    /\/reports\/custom\?from=2026-12-01&to=2026-12-31&group=month&compare=previous-period$/,
  );
  const december = page.getByRole("img", { name: /^Dec 2026:/ });
  await expect(december).toHaveAccessibleName(
    "Dec 2026: 01/12/2026 – 31/12/2026 R$ 67,90, 01/11/2026 – 30/11/2026 R$ 2.944,74",
  );
});

test("comparing needs both dates, and clearing one drops the comparison", async ({ page }) => {
  await page.goto("/finances/reports/custom?from=2026-12-01&to=2026-12-31&compare=previous-year");
  const compare = page.getByRole("combobox", { name: "Compare with" });
  await expect(compare).toHaveValue("previous-year");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);

  await openFilter(page, "dates");
  await page.getByRole("button", { name: "All dates" }).click();

  await expect(page).toHaveURL(/\/reports\/custom$/);
  await expect(compare).toBeDisabled();
  await expect(page.getByText("Pick a start and an end date to compare.")).toBeVisible();
});

test("a group in the report table opens its transactions", async ({ page }) => {
  await page.goto("/finances/reports/custom?from=2026-11-01&to=2026-11-30&group=merchant");
  const report = page.locator("[data-custom-report]");

  await report.getByText("Show as table").click();
  await report.getByRole("link", { name: "Posto Avenida" }).click();

  await expect(page).toHaveURL(/\/transactions\?from=2026-11-01&to=2026-11-30&kind=expense&q=/);
  await expect(page.locator("[data-transaction-table] tbody")).toContainText("Posto Avenida");
});

test("a saved report is listed in the sidebar, and deleting it can be undone", async ({ page }) => {
  const name = `Merchants ${test.info().testId}`;
  await page.goto("/finances/reports/custom?group=merchant&measure=net");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);

  await page.getByRole("textbox", { name: "Report name" }).fill(name);
  await page.getByRole("button", { name: "Save report" }).click();
  const saved = page.locator("[data-saved-reports]");
  await expect(saved.getByRole("link", { name })).toHaveAttribute(
    "href",
    "/finances/reports/custom?measure=net&group=merchant",
  );

  await page.goto("/finances/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();
  await expect(page.getByRole("combobox", { name: "Group by" })).toHaveValue("merchant");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);

  await page.getByRole("button", { name: `Delete ${name}` }).click();
  await expect(saved.getByRole("link", { name })).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Undo deleting ${name}` })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(saved.getByRole("link", { name })).toHaveAttribute(
    "href",
    "/finances/reports/custom?measure=net&group=merchant",
  );

  await page.getByRole("button", { name: `Delete ${name}` }).click();
  await expect(page.getByRole("button", { name: `Undo deleting ${name}` })).toBeVisible();
  await page.reload();
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  await expect(page.getByText(name)).toHaveCount(0);
});

test("the reports page links to a custom report with the same filters", async ({ page }) => {
  await page.goto("/finances/reports?kind=expense");

  await page.getByRole("link", { name: "Open as custom report" }).click();

  await expect(page).toHaveURL(/\/reports\/custom\?kind=expense$/);
  await openFilter(page, "kinds");
  await expect(page.getByRole("checkbox", { name: "Expense", exact: true })).toBeChecked();
});
