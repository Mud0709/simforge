import { expect, test } from "@playwright/test";

import { drawsGraphs } from "./helpers";

test("the page's own sample is real CO₂ data, named with its source, and forecasts", async ({
  page,
}) => {
  await page.goto("/quant/forecast");
  await page.getByRole("button", { name: "Use the sample" }).click();
  await expect(page.getByTestId("forecast-dataset")).toHaveText(
    "real data: CO₂ at Mauna Loa (NOAA)",
  );
  await page.getByRole("button", { name: "Forecast", exact: true }).click();
  await expect(page.getByTestId("why")).toContainText("forecast this series best");
  // The naive forecast is the last month in the file, December 2025: 427.49.
  await expect(page.getByRole("cell", { name: "427.49" }).first()).toBeVisible();
});

// Roadmap 5.6, full stack: the seasonal sample, forecast with every method, scored by rolling
// origin against seasonal naive, then the coverage simulation.
test("forecast a seasonal sample against the baselines", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Sample dataset").selectOption("monthly_season");
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("144");
  await page.getByTestId("to-forecast").click();
  await expect(page.getByRole("heading", { level: 1, name: "Forecasting" })).toBeVisible();

  await page.getByLabel(/^Column/).selectOption("value");
  await page.getByLabel(/^Date column/).selectOption("month");
  await page.getByLabel(/^Seasonal period/).fill("12");
  await page.getByLabel(/^Horizon/).fill("12");
  await page.getByRole("button", { name: "Forecast", exact: true }).click();

  await expect(page.getByTestId("forecast-summary")).toContainText("12 steps ahead");
  await expect(page.getByTestId("forecast-summary")).toContainText("seasonal naive");
  const accuracy = page.getByTestId("forecast-accuracy");
  await expect(accuracy).toContainText("not a general ranking");
  await expect(accuracy.getByRole("row", { name: /^seasonal naive/ })).toContainText(
    "the benchmark",
  );
  await expect(page.getByTestId("forecast-ar")).toContainText("chosen by AIC");
  await expect(page.getByTestId("forecast-table").getByRole("row")).toHaveCount(13);
  // The forecast chart and the per-step MAE chart.
  await drawsGraphs(page, 2);

  await page.locator('header.page-header a[href="/quant/forecast/coverage"]').click();
  await page.getByLabel(/^History length/).fill("40");
  await page.getByLabel(/^Series to simulate/).selectOption("ar1");
  await page.getByRole("button", { name: "Run coverage simulation" }).click();
  const coverage = page.getByTestId("forecast-coverage-table");
  // Exact column: the nominal level; the coverage cell itself is seeded and lands nearby.
  await expect(coverage.getByRole("row", { name: /true parameters/ })).toContainText("95.0%");
  await expect(coverage.getByRole("row", { name: /true parameters/ })).toContainText("of 5,000");
  await expect(coverage.getByRole("row", { name: /fitted/ })).toContainText("observed only");
});

test("a refused request shows the server's reason", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Sample dataset").selectOption("ar1_series");
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("300");
  await page.getByTestId("to-forecast").click();
  await expect(page.getByTestId("forecast-dataset")).toBeVisible();
  await page.getByLabel(/^Column/).selectOption("value");
  await page.getByLabel(/^AR order/).fill("24");
  await page.getByLabel(/^Evaluation origins/).fill("0");
  await page.getByRole("button", { name: "Forecast", exact: true }).click();
  await expect(page.getByTestId("forecast-result")).toBeVisible();
  await page.getByLabel(/^Column/).selectOption("date");
  await page.getByRole("button", { name: "Forecast", exact: true }).click();
  await expect(page.locator(".api-error")).toContainText("not numeric");
});
