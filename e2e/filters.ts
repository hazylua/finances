import { expect, type Page } from "@playwright/test";

export async function openFilter(page: Page, name: string) {
  const menu = page.locator(`details[data-filter="${name}"]`);
  if ((await menu.getAttribute("open")) === null) await menu.locator("summary").click();
  await expect(menu).toHaveAttribute("open", "");
}
