import { expect, test, type Page } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for IB Foundations Q1: browser -> Next.js -> FastAPI -> exact statistics -> SQLite.
// Expected values are worked here by hand, never read back from the page.
//
// Seven values 1 3 5 7 9 11 13 (odd n): median 7; IB halves 1 3 5 and 9 11 13, so Q1 = 3 and
// Q3 = 11; interpolated h = 1.5 -> Q1 = 4 and h = 4.5 -> Q3 = 10. With y = -2x + 1 the IB Q1 of
// y is -2(11) + 1 = -21 (a < 0 swaps the quartiles).
//
// Decimals 0.1 0.1 0.1 0.3 0.3 0.3 0.6: Q1 = 0.1, Q3 = 0.3, upper fence 0.3 + 1.5(0.2) = 0.6
// exactly, so 0.6 is on the fence and is not an outlier.

const results = (page: Page) => page.getByRole("region", { name: "Results" });

async function describe(page: Page, values: string, a = "1", b = "0") {
  await page.goto("/foundations/quant/descriptive");
  await page.getByLabel("Values").fill(values);
  await page.getByLabel(/^Multiply by a/).fill(a);
  await page.getByLabel(/^Then add b/).fill(b);
  await page.getByRole("button", { name: "Describe the data" }).click();
  return shownRunId(page);
}

test("odd n: IB and interpolated quartiles differ, and a < 0 swaps them", async ({ page }) => {
  await describe(page, "13 1 11 3 9 5 7", "-2", "1");
  const q1 = results(page).getByRole("row", { name: /^Lower quartile/ });
  await expect(q1).toContainText("3");
  await expect(q1).toContainText("4");
  const centre = results(page).getByRole("table", { name: "Centre and range" });
  await expect(centre.getByRole("row", { name: /^Median/ })).toContainText("7");
  await expect(results(page).getByRole("row", { name: /^Q₁/ })).toContainText("-21");
  await expect(page.getByRole("figure", { name: /Box plot/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Validation" })).not.toContainText("Fail");
});

test("a value on the fence, in decimals, is not an outlier", async ({ page }) => {
  await describe(page, "0.1, 0.1, 0.1, 0.3, 0.3, 0.3, 0.6");
  await expect(results(page).getByTestId("outliers")).toContainText("= 0.6): none.");
});
