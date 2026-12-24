import { expect, test } from "@playwright/test";

import { drawsGraphs } from "./helpers";

// Hand-checked (as in backend/tests/api/test_quant_correlation_api.py): alpha_col and beta_col
// over rows 1, 2, 4, 5 have deviations -2,-1,1,2 and -1,-2,1,2, so r = 9/10 = 0.9; their ranks
// differ by one swap (sum of d^2 = 2), so r_s = 1 - 6*2/60 = 0.8. With n - 2 = 2 degrees of
// freedom the t-test p-value is exactly 1 - |r| = 0.1, and Spearman's exact p is 8/24.
const CSV = [
  "alpha_col,beta_col,gamma_col,secret_label",
  "1,2,9,x",
  "2,1,7,x",
  "3,NA,8,y",
  "4,4,5,y",
  "5,5,4,z",
  "",
].join("\n");

// Roadmap 5.3, full stack: profile an upload, move to the correlation page, correlate a pair.
test("correlate an uploaded pair and see its p-values and intervals", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Upload a CSV file").check();
  await page.getByLabel(/^CSV file/).setInputFiles({
    name: "pairs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(CSV),
  });
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("5");

  // Client-side navigation keeps the chosen file in memory.
  await page.getByTestId("to-correlation").click();
  await expect(page.getByRole("heading", { level: 1, name: "Correlation" })).toBeVisible();
  await expect(page.getByTestId("correlation-dataset")).toContainText("pairs.csv");

  await page.getByRole("checkbox", { name: "alpha_col", exact: true }).check();
  await page.getByRole("checkbox", { name: "beta_col", exact: true }).check();
  await page.getByRole("button", { name: "Compute correlations" }).click();

  const row = page.getByTestId("correlation-pairs").getByRole("row").nth(1);
  await expect(row).toContainText("alpha_col and beta_col");
  await expect(row.getByRole("cell").nth(0)).toHaveText("4");
  await expect(row.getByRole("cell").nth(1)).toHaveText("0.9");
  await expect(row.getByRole("cell").nth(3)).toHaveText("0.1");
  await expect(row.getByRole("cell").nth(4)).toHaveText("0.8");
  await expect(row.getByRole("cell").nth(6)).toHaveText("0.333333 (exact)");
  await drawsGraphs(page, 1);

  await page.getByRole("button", { name: "Show scatter" }).click();
  await expect(page.locator(".js-plotly-plot")).toHaveCount(2);
});

test("the coverage simulation counts how often intervals contain the true value", async ({
  page,
}) => {
  await page.goto("/quant/correlation");
  await expect(page.getByTestId("correlation-dataset")).toHaveText("sample: lab measurements");
  // The simulation makes its own data, so its page works with no dataset chosen.
  await page.locator('header.page-header a[href="/quant/correlation/coverage"]').click();
  await page.getByLabel(/^Samples/).fill("400");
  await page.getByRole("button", { name: "Run coverage simulation" }).click();
  const table = page.getByTestId("coverage-table");
  await expect(table.getByRole("row")).toHaveCount(3); // header, Pearson, Spearman
  await expect(table).toContainText("of 400");
  await expect(page.getByTestId("exact-coverage")).toBeVisible();
});
