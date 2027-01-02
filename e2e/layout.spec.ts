import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/transactions",
  "/reports",
  "/reports/custom?group=month",
  "/reports/recurring",
  "/reports/trends",
  "/reports/trends?months=12",
  "/reports/merchants",
  "/reports/net-worth",
  "/settings",
];

for (const width of [1440, 390]) {
  test(`nothing crosses its holder's inner edge at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of PAGES) {
      await page.goto(`/finances${path}`);
      await page.waitForLoadState("networkidle");
      const crossings = await page.evaluate(() => {
        const found: string[] = [];
        for (const el of document.querySelectorAll("main [data-scope]")) {
          const style = getComputedStyle(el);
          if (style.position === "absolute" || style.position === "fixed") continue;
          if (style.display === "none" || style.display === "contents") continue;
          let holder = el.parentElement;
          while (holder && getComputedStyle(holder).display === "contents") {
            holder = holder.parentElement;
          }
          if (!holder || holder.tagName === "MAIN") continue;
          const held = getComputedStyle(holder);
          if (held.overflowX !== "visible") continue;
          const outer = holder.getBoundingClientRect();
          const inner = {
            left: outer.left + parseFloat(held.borderLeftWidth) + parseFloat(held.paddingLeft),
            right: outer.right - parseFloat(held.borderRightWidth) - parseFloat(held.paddingRight),
          };
          const box = el.getBoundingClientRect();
          if (box.width === 0) continue;
          const linkHighlightPastWords = 2;
          const rounding = 1;
          const slack = el.matches('[data-scope="link"][data-part="label"]')
            ? linkHighlightPastWords
            : rounding;
          if (box.right > inner.right + slack || box.left < inner.left - slack) {
            found.push(
              `${el.getAttribute("data-scope")}.${el.getAttribute("data-part")} in ${holder.tagName.toLowerCase()}.${holder.className}: ${Math.round(box.left)}–${Math.round(box.right)} vs ${Math.round(inner.left)}–${Math.round(inner.right)}`,
            );
          }
        }
        return found;
      });
      expect(crossings, path).toEqual([]);
      const title = page.getByRole("heading", { level: 1 });
      const cut = await title.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(cut, `${path} title`).toBeLessThanOrEqual(0);
    }
  });
}
