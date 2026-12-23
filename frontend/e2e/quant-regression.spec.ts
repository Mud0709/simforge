import { expect, test } from "@playwright/test";

import { drawsGraphs } from "./helpers";

// Hand-checked (as in backend/tests/quant/stats/test_ols.py): x = 1..5, y = 2, 4, 5, 4, 5 give
// Sxx = 10 and Sxy = 6, so slope 0.6 and intercept 4 - 0.6*3 = 2.2; RSS = 2.4 and TSS = 6, so
// R^2 = 0.6 and adjusted R^2 = 1 - 0.4*4/3 = 0.466667. The row with a missing y is left out.
const CSV = ["x,y,label", "1,2,a", "2,4,a", "3,5,b", "6,NA,b", "4,4,c", "5,5,c", ""].join("\n");

// Roadmap 5.4, full stack: profile an upload, move to the regression page, fit a line.
test("fit a line to an uploaded file and see its coefficients and diagnostics", async ({
  page,
}) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Upload a CSV file").check();
  await page.getByLabel(/^CSV file/).setInputFiles({
    name: "line.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(CSV),
  });
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("6");

  // Client-side navigation keeps the chosen file in memory.
  await page.getByTestId("to-regression").click();
  await expect(page.getByRole("heading", { level: 1, name: "Regression" })).toBeVisible();
  await expect(page.getByTestId("regression-dataset")).toContainText("line.csv");

  await page.getByLabel(/^Response/).selectOption("y");
  await page.getByRole("checkbox", { name: "x", exact: true }).check();
  await page.getByRole("button", { name: "Fit" }).click();

  const slope = page.getByTestId("coefficients").getByRole("row", { name: /^x/ });
  await expect(slope.getByRole("cell").nth(0)).toHaveText("0.6");
  const intercept = page.getByTestId("coefficients").getByRole("row", { name: /^\(intercept\)/ });
  await expect(intercept.getByRole("cell").nth(0)).toHaveText("2.2");
  await expect(page.getByTestId("r2")).toHaveText("0.6 (adjusted 0.466667)");
  await expect(page.getByTestId("fit-summary")).toContainText("1 left out for a missing value");

  // The diagnostics start folded so the default view stays small.
  await expect(page.getByTestId("tests-table")).toBeHidden();
  await page.getByText("Diagnostics: is the straight-line model reasonable?").click();
  await expect(page.getByTestId("tests-table")).toContainText("Breusch-Pagan");
  await drawsGraphs(page, 3);
});

test("the coverage simulation compares classical and robust intervals", async ({ page }) => {
  await page.goto("/quant/regression");
  await expect(page.getByTestId("regression-dataset")).toHaveText("sample: unequal spread");
  // The simulation makes its own data, so its page works with no dataset chosen.
  await page.locator('header.page-header a[href="/quant/regression/coverage"]').click();
  await page.getByLabel(/^Samples/).fill("400");
  await page.getByRole("button", { name: "Run coverage simulation" }).click();
  const table = page.getByTestId("ols-coverage-table");
  await expect(table.getByRole("row")).toHaveCount(6); // header, classical, HC0-HC3
  await expect(table).toContainText("of 400");
  await expect(page.getByTestId("ols-band")).toBeVisible();
});
