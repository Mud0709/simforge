import { devices, expect, test } from "@playwright/test";

// Shared layout checks found in a student walkthrough of every page (2026-12-14).

test("the first Tab reaches a skip link that moves focus past the navigation", async ({ page }) => {
  await page.goto("/foundations/physics/shm");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ viewport: devices["iPhone 13"].viewport, isMobile: true, hasTouch: true });

  // The backtest page has no dataset here, so it checks the page before a run (its coverage
  // simulation, which needs none, is run); the market page is checked with its results.
  for (const path of ["/foundations/economy/market", "/quant/backtest", "/experiments"]) {
    test(`${path} does not scroll sideways after a run`, async ({ page }) => {
      await page.goto(path);
      const run = page.getByRole("button", { name: /^Run/ }).first();
      if ((await run.count()) > 0 && (await run.isEnabled())) {
        await run.click();
        await page.waitForLoadState("networkidle");
      }
      const width = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth,
        screen: document.documentElement.clientWidth,
      }));
      expect(width.page).toBeLessThanOrEqual(width.screen);
    });
  }
});
