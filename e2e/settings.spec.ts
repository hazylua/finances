import { expect, test } from "@playwright/test";

test("Sync now syncs the chosen provider's connections from the sidebar", async ({ page }) => {
  await page.goto("/finances/transactions");
  const sync = page.locator("[data-sync-now]");

  await expect(sync).toContainText("Sample data");
  const provider = sync.getByRole("combobox", { name: "Provider" });
  if ((await provider.count()) > 0) await provider.selectOption("fake");
  await sync.getByRole("button", { name: "Sync now" }).click();

  await expect(page.locator("[data-sync-result]")).toHaveText(/^Synced \d+ transactions$/);
  await expect(page.getByRole("heading", { level: 1, name: "Transactions" })).toBeVisible();
});

test("Organizze settings save, keep the API key, and add the provider to the sidebar", async ({
  page,
}) => {
  await page.goto("/finances/settings");
  const form = page.locator("[data-organizze-settings]");

  await form.getByRole("checkbox", { name: "Sync from Organizze" }).check();
  await form.getByRole("textbox", { name: "Email" }).fill("me@example.com");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toHaveText("Add an API key to turn Organizze on.");

  await form.getByRole("checkbox", { name: "Sync from Organizze" }).check();
  await form.getByRole("textbox", { name: "Email" }).fill("me@example.com");
  await form.getByLabel("API key").fill("e2e-api-key");
  await form.getByRole("combobox", { name: "Sync every" }).selectOption("60");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

  await page.goto("/finances/settings");
  await expect(form.getByLabel("API key (saved)")).toBeVisible();
  await expect(form.getByLabel("API key")).toHaveValue("");
  await expect(form.getByRole("combobox", { name: "Sync every" })).toHaveValue("60");
  await expect(page.locator("[data-sync-now] select")).toContainText("Organizze");
});

test("settings list each category with how many transactions it holds", async ({ page }) => {
  await page.goto("/finances/settings");
  const categories = page.getByRole("region", { name: "Categories" });

  await expect(categories.locator("[data-category]").filter({ hasText: "Rent" })).toContainText(
    "Expense",
  );
  await expect(async () => {
    await page.reload();
    await expect(
      categories.locator("[data-category]").filter({ hasText: "Health" }).getByText("Unused"),
    ).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await expect(categories.getByRole("button", { name: "Add category" })).toBeVisible();
});
