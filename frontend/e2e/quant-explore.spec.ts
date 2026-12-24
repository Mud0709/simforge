import { expect, test } from "@playwright/test";

import { drawsGraphs } from "./helpers";

// Hand-checked (as in backend/tests/api/test_quant_explore_api.py): row 4 has no date; in time
// order alpha_col is 1, 2, 3, 4 (r1 = 0.25) and the dates step 1, 1, 7 days (one gap).
const CSV = [
  "zz_day,alpha_col,beta_col,secret_label",
  "2024-01-03,3,30,x",
  "2024-01-01,1,10,x",
  "2024-01-02,2,NA,y",
  "NA,5,50,z",
  "2024-01-10,4,40,y",
  "",
].join("\n");

// Roadmap 5.2, full stack: profile an upload, move to the explore page, explore in time order.
test("explore an uploaded file in time order and find its gap", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Upload a CSV file").check();
  await page.getByLabel(/^CSV file/).setInputFiles({
    name: "series.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(CSV),
  });
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("5");

  // Client-side navigation keeps the chosen file in memory.
  await page.getByTestId("to-explore").click();
  await expect(page.getByRole("heading", { name: "Explore a dataset" })).toBeVisible();
  await expect(page.getByTestId("explore-dataset")).toContainText("series.csv");

  await page.getByRole("checkbox", { name: "alpha_col", exact: true }).check();
  await page.getByRole("checkbox", { name: "beta_col", exact: true }).check();
  await page.getByLabel(/^Date column/).selectOption("zz_day");
  await page.getByRole("button", { name: "Explore" }).click();

  const table = page.getByTestId("explore-columns");
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByRole("row").nth(1)).toContainText("0.25");
  await expect(page.getByTestId("lag1-order")).toContainText("time order (by zz_day)");
  await expect(page.getByTestId("scatter-subset")).toContainText("All 4 complete rows");
  // Two columns are drawn as one scatter plot: Plotly's splom cannot draw that single panel.
  const scatter = page.getByRole("figure", { name: "Scatter matrix of alpha_col, beta_col" });
  await expect(scatter.locator(".main-svg").first()).toBeVisible();
  await expect(page.getByText(/could not be (drawn|loaded)/)).toHaveCount(0);
  await page.getByRole("tab", { name: "alpha_col over time" }).click();
  await expect(page.getByTestId("time-summary")).toContainText("1 rows without a valid date");
  await expect(page.getByTestId("time-summary")).toContainText("1 gaps");
  await drawsGraphs(page, 3); // scatter matrix + 2 time plots
});

test("the explore page opens on a sample, already drawn", async ({ page }) => {
  await page.goto("/quant/explore");
  await expect(page.getByTestId("explore-dataset")).toHaveText("sample: lab measurements");
  await expect(page.getByTestId("explore-result")).toBeVisible();
});

test("a scatter matrix of three columns draws its points", async ({ page }) => {
  await page.goto("/quant/explore");
  await expect(page.getByTestId("explore-result")).toBeVisible();
  const boxes = page.getByRole("group", { name: /columns/i }).getByRole("checkbox");
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).check();
  await page.getByRole("button", { name: "Explore" }).click();
  const matrix = page.getByRole("figure", { name: /^Scatter matrix of .+, .+, .+/ });
  await expect(matrix).toBeVisible();
  // The build without this kind of graph turns it into an empty scatter plot, without an error.
  await expect
    .poll(() =>
      matrix.evaluate(
        (el) => (el as unknown as { _fullData?: { type: string }[] })._fullData?.[0]?.type,
      ),
    )
    .toBe("splom");
});
