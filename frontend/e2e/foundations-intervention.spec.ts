import { expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for the IB intervention lab (Track A, A3): browser -> Next.js -> FastAPI -> SQLite.
// Expected values are worked here by hand, never read back from the page. Defaults:
// Qd = 1000 - 50P and Qs = -200 + 100P give P* = 8, Q* = 600, supply starting at P = 2.
// A tax of 3: Pc = 8 + 3·100/150 = 10, Pp = 7, Q = 500, CS = (20 - 10)·500/2 = 2500,
// PS = (7 - 2)·500/2 = 1250, revenue 1500, DWL = 3·100/2 = 150. Levied on buyers instead,
// every number is the same. A ceiling of 9 is above P* = 8, so it does not bind. A tax of 20
// leaves sellers below where supply starts (the limit is (8 - 2)·150/50 = 18), so it is refused.

const run = (page: import("@playwright/test").Page) =>
  page.getByRole("button", { name: "Run", exact: true }).click();

async function expectDefaultTax(page: import("@playwright/test").Page) {
  const results = page.getByRole("region", { name: "Results" });
  await expect(results.getByTestId("after-consumer_price")).toHaveText("10");
  await expect(results.getByTestId("after-producer_price")).toHaveText("7");
  await expect(results.getByTestId("after-quantity_traded")).toHaveText("500");
  await expect(results.getByTestId("after-consumer_surplus")).toHaveText("2500");
  await expect(results.getByTestId("after-producer_surplus")).toHaveText("1250");
  await expect(results.getByTestId("after-government_balance")).toHaveText("1500");
  await expect(results.getByTestId("after-deadweight_loss")).toHaveText("150");
}

test("the default tax of 3: Pc 10, Pp 7, Q 500, DWL 150, chart drawn, checks pass", async ({
  page,
}) => {
  await page.goto("/foundations/economy/intervention");
  await run(page);
  await shownRunId(page);
  await expectDefaultTax(page);
  const vis = page.getByRole("region", { name: "Visualisation" });
  await expect(vis.locator(".chart .main-svg").first()).toBeVisible();
  await expect(page.getByTestId("why")).toContainText("Buyers and sellers both lose from this tax");
  const validation = page.getByRole("region", { name: "Validation" });
  await expect(validation.locator(".check-status.pass").first()).toBeVisible();
  await expect(validation.locator(".check-status:not(.pass)")).toHaveCount(0);
});

test("levying the tax on buyers gives the same numbers", async ({ page }) => {
  await page.goto("/foundations/economy/intervention");
  await page.getByLabel(/^Paid to or by/).selectOption("buyers");
  await run(page);
  await shownRunId(page);
  await expectDefaultTax(page);
});

test("a ceiling of 9 does not bind", async ({ page }) => {
  await page.goto("/foundations/economy/intervention");
  await page.getByLabel(/^Policy/).selectOption("price_ceiling");
  await page.getByLabel(/^Maximum price/).fill("9");
  await run(page);
  await shownRunId(page);
  await expect(page.getByTestId("binding")).toHaveText("does not bind");
});

test("a tax of 20 shows the server's reason", async ({ page }) => {
  await page.goto("/foundations/economy/intervention");
  await page.getByLabel(/^Tax per unit t/).fill("20");
  await run(page);
  await expect(page.getByRole("alert").filter({ hasText: "use a tax below 18" })).toBeVisible();
});

test("the subject page links to the intervention lab", async ({ page }) => {
  await page.goto("/foundations/economy");
  await page.getByRole("link", { name: "Taxes, subsidies and price controls" }).click();
  await expect(page).toHaveURL(/\/foundations\/economy\/intervention$/);
});
