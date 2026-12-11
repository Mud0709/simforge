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

  const single = page.getByRole("region", { name: "Backtest a rule" });
  await single.getByLabel(/^Price column/).fill("price");
  await single.getByLabel(/^Date column/).fill("date");
  await single.getByLabel(/^Lookback/).fill("1");
  await single.getByRole("button", { name: "Run the backtest" }).click();

  const table = page.getByTestId("backtest-metrics");
  // Business-day dates: 252 periods a year, suggested; 1,000 prices, f = 1, so m = 997.
  await expect(table).toContainText("997 periods, 252 a year (suggested from the dates)");
  await expect(table.getByRole("row", { name: /^Trades/ })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Buy and hold" })).toBeVisible();
  await expect(page.getByTestId("backtest-result")).toContainText("assumes the period returns");
  // The equity chart and the drawdown-and-position chart.
  await expect(single.locator(".js-plotly-plot")).toHaveCount(2);

  await single.getByLabel(/^Price column/).fill("date");
  await single.getByRole("button", { name: "Run the backtest" }).click();
  await expect(single.locator(".api-error")).toContainText("not numeric");
});

// Roadmap 6.2, full stack: momentum lookbacks chosen fold by fold on the momentum sample, then
// the coverage simulation.
test("choose settings in-sample and judge them out of sample", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Sample dataset").selectOption("momentum_prices");
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("1,000");
  await page.getByTestId("to-backtest").click();

  const oos = page.getByRole("region", { name: "Out of sample" });
  await oos.getByLabel(/^Price column/).fill("price");
  await oos.getByLabel(/^Date column/).fill("date");
  await oos.getByLabel(/^Lookbacks to try/).fill("1, 5, 20, 60");
  await oos.getByLabel(/^Bootstrap resamples/).fill("200");
  await oos.getByRole("button", { name: "Run the out-of-sample test" }).click();

  // Span start = 60 + 2; rolling 250/125 over 938 periods: test windows from 312, 6 folds.
  const folds = oos.getByTestId("oos-folds");
  await expect(folds.getByRole("row")).toHaveCount(7);
  await expect(folds.getByRole("row").nth(1)).toContainText("312 to 436");
  await expect(oos.getByTestId("oos-intervals")).toContainText("illustrative only");
  await expect(oos.getByTestId("oos-metrics")).toContainText("688 out-of-sample periods");

  const cov = page.getByRole("region", { name: "How sure is a Sharpe ratio?" });
  await cov.getByLabel(/^Returns to simulate/).selectOption("ar1");
  await cov.getByRole("button", { name: "Run coverage simulation" }).click();
  await expect(cov.getByTestId("sharpe-coverage-table")).toContainText("95% is not the limit");
});
