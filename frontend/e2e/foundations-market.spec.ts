import { expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for the IB market lab (Track A, A1): browser -> Next.js -> FastAPI -> SQLite.
// Expected values are worked here by hand, never read back from the page. Defaults:
// Qd = 1000 - 50P and Qs = -200 + 100P give P* = 1200/150 = 8, Q* = 600; demand shifted right
// by 300 gives 1300 - 50P = -200 + 100P, so P* = 10 and Q* = 800. At P = 6 (gap -4):
// Qd = 1300 - 300 = 1000, Qs = -200 + 600 = 400, a shortage of 600 with 400 traded.

test("the default market: equilibrium 8 -> 10 and 600 -> 800, both charts drawn", async ({
  page,
}) => {
  await page.goto("/foundations/economy/market");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  await expect(page.getByTestId("p-star-before")).toHaveText("8");
  await expect(page.getByTestId("p-star-after")).toHaveText("10");
  await expect(page.getByTestId("q-star-after")).toHaveText("800");
  await expect(page.getByTestId("situation")).toContainText("equilibrium");
  const vis = page.getByRole("region", { name: "Visualisation" });
  await expect(vis.locator(".chart .main-svg").first()).toBeVisible();
  await expect(vis.locator(".chart")).toHaveCount(2);
});

test("a price 4 below equilibrium shows a shortage of 600, with 400 traded", async ({ page }) => {
  await page.goto("/foundations/economy/market");
  await page.getByLabel(/Examine a price above equilibrium by/).fill("-4");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  await expect(page.getByTestId("situation")).toContainText("shortage of 600 units; 400 units");
});

test("the subject page links to the market lab", async ({ page }) => {
  await page.goto("/foundations/economy");
  await page.getByRole("link", { name: "Market equilibrium and elasticity" }).click();
  await expect(page).toHaveURL(/\/foundations\/economy\/market$/);
});
