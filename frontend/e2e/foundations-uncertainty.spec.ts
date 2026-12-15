import { expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for the IB uncertainty and graphing labs (Track A, P11): browser -> Next.js ->
// FastAPI -> SQLite. Expected values are worked here, never read back from the page.
// Propagation defaults: (10 ± 0.1) × (5 ± 0.2). IB rule 50 × (0.01 + 0.04) = 2.5 (5 %); true
// worst case 10.1 × 5.2 − 50 = 2.52; uniform errors give sd √((100 + 1/300)(25 + 1/75) − 2500)
// = 1.19026, and 100,000 draws put the sample sd within 1 % of it (its relative standard error
// is about 0.2 %).
// Graphing defaults: x = 1..5, y = 2.1, 3.9, 6.2, 7.8, 10.1, Δy = 0.3. Worked by hand: the
// steepest line through every bar joins the bottom of bar 1 (1, 1.8) and the top of bar 4
// (4, 8.1), m = 6.3/3 = 2.1 (it passes bars 2, 3 and 5: 3.9, 6.0, 10.2 are inside); the
// shallowest joins the top of bar 2 (2, 4.2) and the bottom of bar 5 (5, 9.8), m = 5.6/3 =
// 1.86667 (it passes 2.33, 6.07, 7.93 at x = 1, 3, 4). Δm = (2.1 − 1.86667)/2 = 0.116667.

test("propagation defaults: IB 2.5, worst case 2.52, sample sd near 1.19; checks pass", async ({
  page,
}) => {
  await page.goto("/foundations/physics/uncertainty");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  await expect(page.getByRole("region", { name: "Visualisation" }).locator(".chart")).toHaveCount(
    1,
  );
  await expect(page.getByTestId("ib-absolute")).toContainText("2.5 (5 %)");
  await expect(page.getByTestId("exact-deviation")).toContainText("2.52");
  const sd = Number((await page.getByTestId("mc-sd").textContent())!.trim());
  expect(Math.abs(sd - 1.19026)).toBeLessThan(0.012);
  const validation = page.getByRole("region", { name: "Validation" });
  await expect(validation.locator(".check-status.fail")).toHaveCount(0);
});

test("a normal shape with divide shows the server's reason", async ({ page }) => {
  await page.goto("/foundations/physics/uncertainty");
  await page.getByLabel("Operation").selectOption("divide");
  await page.getByLabel("Error shape").selectOption("normal");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "no mean" })).toBeVisible();
});

test("graphing defaults: max and min gradient lines and Δm", async ({ page }) => {
  await page.goto("/foundations/physics/graphing");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  await expect(page.getByTestId("max-gradient")).toContainText("gradient 2.1,");
  await expect(page.getByTestId("min-gradient")).toContainText("gradient 1.86667");
  await expect(page.getByTestId("gradient-uncertainty")).toContainText("0.116667");
  const validation = page.getByRole("region", { name: "Validation" });
  await expect(validation.locator(".check-status.fail")).toHaveCount(0);
});

test("the no-line-fits preset says so and shows the fallback", async ({ page }) => {
  await page.goto("/foundations/physics/graphing");
  await page.getByRole("button", { name: "no line fits" }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("graphing-sentence")).toContainText(
    "No straight line passes through every error bar",
  );
  // Fallback: (1, 1.9) to (5, 10.0) gives 8.1/4 = 2.025.
  await expect(page.getByTestId("max-gradient")).toContainText("gradient 2.025");
});

test("a bad line in the data is named before anything is sent", async ({ page }) => {
  await page.goto("/foundations/physics/graphing");
  await page.getByLabel(/^Points/).fill("1, 2, 0.1\n2, oops, 0.1\n3, 4, 0.1");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Line 2" })).toBeVisible();
});

test("the Physics page links to both labs", async ({ page }) => {
  await page.goto("/foundations/physics");
  await page.getByRole("link", { name: "Open Propagating uncertainties" }).click();
  await expect(page).toHaveURL(/\/foundations\/physics\/uncertainty$/);
  await page.goto("/foundations/physics");
  await page.getByRole("link", { name: "Open Graphs with error bars" }).click();
  await expect(page).toHaveURL(/\/foundations\/physics\/graphing$/);
});
