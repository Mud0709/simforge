import { expect, test } from "@playwright/test";

// Roadmap 6.1, full stack: the momentum sample, a momentum rule beside buy-and-hold, then a
// refused request (a non-price column).
test("backtest a momentum rule on a sample", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Sample dataset").selectOption("momentum_prices");
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("1,000");
  await page.getByTestId("to-backtest").click();
  await expect(page.getByRole("heading", { level: 1, name: "Backtesting" })).toBeVisible();

  await page.getByLabel(/^Price column/).fill("price");
  await page.getByLabel(/^Date column/).fill("date");
  await page.getByLabel(/^Lookback/).fill("1");
  await page.getByRole("button", { name: "Run the backtest" }).click();

  const table = page.getByTestId("backtest-metrics");
  // Business-day dates: 252 periods a year, suggested; 1,000 prices, f = 1, so m = 997.
  await expect(table).toContainText("997 periods, 252 a year (suggested from the dates)");
  await expect(table.getByRole("row", { name: /^Trades/ })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Buy and hold" })).toBeVisible();
  await expect(page.getByTestId("backtest-result")).toContainText("assumes the period returns");
  // The equity chart and the drawdown-and-position chart.
  await expect(page.locator(".js-plotly-plot")).toHaveCount(2);

  await page.getByLabel(/^Price column/).fill("date");
  await page.getByRole("button", { name: "Run the backtest" }).click();
  await expect(page.locator(".api-error")).toContainText("not numeric");
});
