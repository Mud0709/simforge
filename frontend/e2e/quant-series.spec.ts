import { expect, test } from "@playwright/test";

import { showGraph } from "./helpers";

// 30 values given newest first, so the date column has to put them in order (the order itself
// is checked in backend/tests/quant/series/test_model.py): 0.5t plus a repeating pattern.
const rows = Array.from({ length: 30 }, (_, t) => {
  const day = String(t + 1).padStart(2, "0");
  return `2024-01-${day},${((7 * t) % 11) + 0.5 * t}`;
}).reverse();
const CSV = ["day,level", ...rows, ""].join("\n");

// Roadmap 5.5, full stack: profile an upload, move to the series page, difference it.
test("analyse an uploaded series: transform, ACF and the stationarity tests", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Upload a CSV file").check();
  await page.getByLabel(/^CSV file/).setInputFiles({
    name: "levels.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(CSV),
  });
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("30");

  await page.getByTestId("to-series").click();
  await expect(page.getByRole("heading", { level: 1, name: "Time series" })).toBeVisible();
  await expect(page.getByTestId("series-dataset")).toContainText("levels.csv");

  await page.getByLabel(/^Column/).selectOption("level");
  await page.getByLabel(/^Date column/).selectOption("day");
  await page.getByLabel(/^Transform/).selectOption("difference");
  await page.getByRole("button", { name: "Analyse" }).click();

  // 30 levels give 29 differences; below 50 values the tests are not run, and say why.
  await expect(page.getByTestId("series-summary")).toContainText("29 (from 30 values");
  await page.getByRole("tab", { name: "Autocorrelation" }).click();
  await expect(page.getByTestId("ljung-box")).toContainText("Ljung-Box over 5 lags");
  await expect(page.getByTestId("series-tests")).toContainText("need at least 50 values");
  await expect(page.getByTestId("series-stl")).toHaveCount(0);
  await showGraph(page, /^Autocorrelation$/);
  await showGraph(page, /^Partial autocorrelation$/);
});

test("a sample with a season: both tests and the decomposition", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Sample dataset").selectOption("monthly_season");
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("144");
  await page.getByTestId("to-series").click();
  await expect(page.getByTestId("series-dataset")).toBeVisible();
  await page.getByLabel(/^Column/).selectOption("value");
  await page.getByLabel(/^Date column/).selectOption("month");
  await page.getByLabel(/^Seasonal period/).fill("12");
  await page.getByLabel(/^Stationarity tests include/).selectOption("ct");
  await page.getByRole("button", { name: "Analyse" }).click();
  const tests = page.getByTestId("series-tests");
  await expect(tests.getByRole("row", { name: /^ADF/ })).toContainText("has a unit root");
  await expect(tests.getByRole("row", { name: /^KPSS/ })).toContainText("is stationary");
  await expect(page.getByTestId("series-reading")).toContainText("Joint reading at 5%");
  await page.getByRole("tab", { name: "Trend and season" }).click();
  await expect(page.getByTestId("series-stl")).toContainText("Trend window 23");
});
