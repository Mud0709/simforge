import { expect, test } from "@playwright/test";

import { drawsGraphs, unfold } from "./helpers";

// Roadmap 6.3 and 6.4, full stack: momentum lookbacks on the momentum sample, ranked in-sample
// and graded out-of-sample, with the shuffle null and the deflated Sharpe ratio.
test("see how the best of many settings fares out of sample", async ({ page }) => {
  await page.goto("/quant/datasets");
  await page.getByLabel("Sample dataset").selectOption("momentum_prices");
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("1,000");
  await page.getByTestId("to-overfitting").click();
  await expect(page.getByRole("heading", { level: 1, name: "Overfitting" })).toBeVisible();

  const lab = page.getByRole("region", { name: /How good does the best/ });
  await lab.getByLabel(/^Price column/).selectOption("price");
  await lab.getByLabel(/^Date column/).selectOption("date");
  await lab.getByLabel(/^Rule/).selectOption("momentum");
  await lab.getByLabel(/^Lookbacks to try/).fill("1, 5, 20, 60");
  await lab.getByLabel(/^Shuffles B/).fill("100");
  await lab.getByRole("button", { name: "Run the overfitting test" }).click();

  const settings = lab.getByTestId("overfit-settings");
  await expect(settings.getByRole("row")).toHaveCount(5); // header and four settings
  await expect(settings).toContainText("best in-sample");
  await expect(lab.getByTestId("overfit-null")).toContainText("Monte Carlo permutation p-value");
  await expect(lab.getByTestId("overfit-deflated")).toContainText("DSR");
  await expect(lab.getByTestId("overfit-deflated")).toContainText("asymptotic, i.i.d. returns");
  await expect(lab.getByTestId("overfit-degradation")).toContainText("asymptotic guide");
  await expect(lab.getByTestId("overfit-split")).toContainText("252 a year");
  // Momentum: one line chart, the scatter and the null histogram.
  await drawsGraphs(lab, 3);
  await unfold(lab, "Full results, checks and assumptions");
  await expect(lab.getByRole("heading", { name: "Checks" })).toBeVisible();
});
