import { expect, test, type Page } from "@playwright/test";

import { openFilter } from "./filters";

function results(page: Page) {
  return page.locator("[data-transaction-table] [data-scope=table-toolbar][data-part=count]");
}

test("the main navigation links the pages and marks the current one", async ({ page }) => {
  await page.goto("/finances/");
  const nav = page.getByRole("navigation", { name: "Main" });

  await nav.getByRole("link", { name: "Transactions" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Transactions" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await nav.getByRole("link", { name: "Cash flow and categories" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Cash flow and categories" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();

  await nav.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
});

test("on a phone, More opens the sidebar as a drawer for the places without a tab", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/finances/");
  const places = page.getByRole("navigation", { name: "Places" });
  const settings = page.getByRole("link", { name: "Settings", exact: true });
  await expect(settings).toBeHidden();

  await places.getByRole("button", { name: "More" }).click();
  await expect(settings).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();

  await places.getByRole("button", { name: "More" }).click();
  await settings.click();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(places.getByRole("button", { name: "More" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(settings).toBeHidden();
});

test("an account on the overview opens its transactions", async ({ page }) => {
  await page.goto("/finances/");

  await page.getByRole("link", { name: "Conta Corrente" }).click();

  await expect(page).toHaveURL(/\/transactions\?account=/);
  await openFilter(page, "accounts");
  await expect(page.getByRole("checkbox", { name: "Conta Corrente", exact: true })).toBeChecked();
  await expect(
    page.locator("[data-transaction-table] [data-flow-kind] [data-column=account]"),
  ).toHaveText(Array.from({ length: 6 }, () => "Conta Corrente"));
});

test("filters in the URL apply on load, and unreadable ones are reported", async ({ page }) => {
  await page.goto("/finances/transactions?kind=transfer&min=abc");

  await openFilter(page, "kinds");
  await expect(page.getByRole("checkbox", { name: "Transfer", exact: true })).toBeChecked();
  await expect(results(page)).toHaveText("6 transactions");
  await expect(page.getByRole("status").filter({ hasText: "in this link" })).toHaveText(
    "Some filters in this link weren't applied: lowest amount.",
  );
});

test("filtering in the page updates the URL, and Back restores the earlier results", async ({
  page,
}) => {
  await page.goto("/finances/transactions");
  const everything = await results(page).textContent();
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);

  await openFilter(page, "kinds");
  await page.getByRole("checkbox", { name: "Transfer", exact: true }).check();
  await expect(page).toHaveURL(/\/transactions\?kind=transfer$/);
  await expect(results(page)).toHaveText("6 transactions");

  await page.getByRole("checkbox", { name: "Transfer", exact: true }).uncheck();
  await page.getByRole("searchbox", { name: "Merchant or description" }).fill("posto");
  await page.getByRole("searchbox", { name: "Merchant or description" }).press("Enter");
  await expect(page).toHaveURL(/\/transactions\?q=posto$/);
  await expect(results(page)).toHaveText("1 transaction");
  await expect(page.locator("[data-transaction-table] tbody")).toContainText("Posto Avenida");

  await page.goBack();
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(results(page)).toHaveText(everything ?? "");
  await expect(page.getByRole("searchbox", { name: "Merchant or description" })).toHaveValue("");

  await page.goBack();
  await expect(page).toHaveURL(/\/transactions\?kind=transfer$/);
  await openFilter(page, "kinds");
  await expect(page.getByRole("checkbox", { name: "Transfer", exact: true })).toBeChecked();
  await expect(results(page)).toHaveText("6 transactions");
});

test("a category picked in the table is saved", async ({ page }) => {
  await page.goto("/finances/transactions?q=restaurante");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  const category = page.getByRole("combobox", { name: /^Category for Restaurante Sabor Caseiro/ });
  await expect(category).toHaveValue("");

  const saved = page.waitForResponse(/\/_actions\/transactions\.categorize/);
  await category.selectOption({ label: "Restaurants" });
  expect((await saved).ok()).toBe(true);

  await page.reload();
  await expect(category.locator("option:checked")).toHaveText("Restaurants");
});

test("the reports page totals the filtered period", async ({ page }) => {
  await page.goto("/finances/reports?from=2026-12-01&to=2026-12-31");
  const figure = (measure: string) =>
    page.locator(
      `[data-financial-summary][data-measure=${measure}] [data-scope=stat][data-part=value]`,
    );

  await expect(figure("income")).toHaveText("5.000,00");
  await expect(figure("expenses")).toHaveText("67,90");
  await expect(
    page.locator("[data-financial-summary][data-measure=net] [data-scope=amount][data-part=value]"),
  ).toHaveText("4.932,10");
  await expect(figure("savings-rate")).toHaveText("98,6");

  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  await openFilter(page, "dates");
  await page.getByRole("button", { name: "All dates" }).click();
  await expect(page).toHaveURL(/\/reports$/);
  await expect(figure("income")).toHaveText("10.137,24");
  await expect(figure("expenses")).toHaveText("3.012,64");
});

test("a month in the cash flow chart shows its values on focus", async ({ page }) => {
  await page.goto("/finances/reports");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);

  await page.getByRole("img", { name: /^Nov: Money in/ }).focus();

  const tooltip = page.locator("[data-chart-tooltip]");
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText("Nov");
  await expect(tooltip).toContainText("R$ 2.192,50 Net");
  await expect(tooltip).toContainText("R$ 5.137,24 Money in");
  await expect(tooltip).toContainText("R$ 2.944,74 Money out");
});

test("a category total links to its transactions under the same filter", async ({ page }) => {
  await page.goto("/finances/reports");
  const expenses = page.getByRole("region", { name: "Money out by category" });

  await expenses.getByRole("link", { name: "Rent" }).click();

  await expect(page).toHaveURL(/\/transactions\?category=[^&]+&kind=expense$/);
  await expect(results(page)).toHaveText("1 transaction");
  await expect(page.locator("[data-transaction-table] tbody")).toContainText("IMOBILIARIA");
});

test("sorting by a column orders the whole list on the server", async ({ page }) => {
  await page.goto("/finances/transactions?kind=expense");
  const amount = page.getByRole("button", { name: "Amount" });

  const header = page.locator("th[data-column=amount]");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  await amount.click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await amount.click();

  await expect(header).toHaveAttribute("aria-sort", "ascending");
  await expect(page.locator("[data-transaction-table] tbody tr").first()).toContainText(
    "IMOBILIARIA",
  );
});

test("the recurring payments page explains when it has nothing to show", async ({ page }) => {
  await page.goto("/finances/reports/recurring");

  await expect(page.getByRole("heading", { level: 1, name: "Recurring payments" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Recurring" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.locator("[data-recurring-payments-empty]")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "No recurring payments" })).toBeVisible();
});

test("a refund marked from the table moves to its purchase's category", async ({ page }) => {
  await page.goto("/finances/transactions?q=farmacia");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  const purchase = page.getByRole("combobox", { name: /^Category for Farmácia Central/ });
  const categorized = page.waitForResponse(/\/_actions\/transactions\.categorize/);
  await purchase.selectOption({ label: "Health" });
  expect((await categorized).ok()).toBe(true);

  await page
    .getByRole("button", { name: /^Mark Estorno - Farmácia Central .* as a refund$/ })
    .click();

  const refund = page.getByRole("combobox", { name: /^Category for Estorno - Farmácia Central/ });
  await expect(refund.locator("option:checked")).toHaveText("Health");
  await expect(page.getByRole("button", { name: /as a refund$/ })).toHaveCount(0);

  for (const select of [refund, purchase]) {
    const cleared = page.waitForResponse(/\/_actions\/transactions\.categorize/);
    await select.selectOption({ label: "No category" });
    expect((await cleared).ok()).toBe(true);
  }
});

test("the overview leads with the net position and lists what was paid by this day last month", async ({
  page,
}) => {
  await page.goto("/finances/");
  const net = page.getByRole("region", { name: "Net position" });

  await expect(net.locator("[data-scope=stat][data-part=value]")).toHaveText("7.124,60");
  await expect(
    page.getByRole("region", { name: "Not paid yet this month" }).getByRole("link"),
  ).not.toHaveCount(0);
});

test("spending trends show each month with its savings rate, and categories month by month", async ({
  page,
}) => {
  await page.goto("/finances/reports/trends");
  await expect(page.getByRole("heading", { level: 1, name: "Spending trends" })).toBeVisible();
  const months = page.locator("[data-trend-months] [data-month]");
  for (const seeded of ["2026-11", "2026-12"]) {
    await expect(months.and(page.locator(`[data-month="${seeded}"]`))).toBeVisible();
  }
  const categoryAndAverage = 2;
  await expect(page.locator("[data-trend-categories] thead th")).toHaveCount(
    (await months.count()) + categoryAndAverage,
  );
  await expect(page.locator("[data-trend-months] tfoot")).toContainText("Average");

  await page.getByRole("link", { name: "12 months" }).click();
  await expect(page.getByRole("link", { name: "12 months" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("merchants rank spending by payee and link to their transactions", async ({ page }) => {
  await page.goto("/finances/reports/merchants?months=12");
  const rows = page.locator("[data-merchants] tbody tr");
  await expect(rows.first()).toBeVisible();
  await rows.first().getByRole("link").click();
  await expect(page).toHaveURL(/\/transactions\?.*q=/);
});

test("net worth shows month-end balances", async ({ page }) => {
  await page.goto("/finances/reports/net-worth");
  await expect(page.getByRole("heading", { level: 1, name: "Net worth" })).toBeVisible();
  await expect(page.locator("[data-balance-history]")).toBeVisible();
});
