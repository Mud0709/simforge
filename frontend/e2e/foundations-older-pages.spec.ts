import { expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Pictures and options added to the first IB pages. Expected values are worked here by hand.

type Page = import("@playwright/test").Page;
const run = (page: Page) => page.locator('button[type="submit"][form="lab-form"]').click();

test("a trolley moves with the three motion graphs", async ({ page }) => {
  await page.goto("/foundations/physics/kinematics");
  await run(page);
  await shownRunId(page);
  // u = 4, a = -2 for 5 s: s = 4·5 - 25 = -5 m at the end.
  await page.getByRole("button", { name: "Pause" }).click();
  const time = page.getByRole("slider", { name: "Time", exact: true });
  await time.fill((await time.getAttribute("max"))!);
  await expect(page.getByTestId("trolley")).toHaveAttribute("data-x", /^-5(\.0+\d*)?$/);
});

test("a collision in a plane is drawn, and so is the field between two bodies", async ({
  page,
}) => {
  await page.goto("/foundations/physics/collisions");
  await page.getByRole("button", { name: /^Collision in a plane/ }).click();
  await run(page);
  await shownRunId(page);
  await expect(page.getByTestId("body-1")).toBeVisible();
  await expect(page.getByTestId("body-2")).toBeVisible();

  await page.goto("/foundations/physics/gravity");
  await page.getByRole("button", { name: "Field between two bodies" }).click();
  await run(page);
  await expect(page.getByTestId("field-line")).toHaveCount(32);
  await expect(page.getByText("Pulls cancel", { exact: true })).toBeVisible();
});

test("the physics list links to damping and resonance", async ({ page }) => {
  await page.goto("/foundations/physics");
  await page.getByRole("link", { name: "Resonance", exact: true }).click();
  await expect(page).toHaveURL(/\/physics\/oscillator\/resonance$/);
});

test("surplus and elasticity have their own graphs", async ({ page }) => {
  await page.goto("/foundations/economy/market");
  await run(page);
  await shownRunId(page);
  await page.getByRole("tab", { name: "Surplus" }).click();
  await expect(page.getByText(/that is consumer surplus/)).toBeVisible();
  // Demand is 1300 - 50P after the shift; from P = 10 (Q = 800) PED = -50·10/800 = -0.625.
  await page.getByRole("tab", { name: "Elasticity (HL)" }).click();
  await expect(page.getByText(/PED is −0.625: demand is inelastic/)).toBeVisible();
});

test("a 100% tax and a minimum wage of 10", async ({ page }) => {
  await page.goto("/foundations/economy/intervention");
  await page.getByLabel("Policy", { exact: true }).selectOption("percentage_tax");
  await page.getByLabel(/^Tax rate/).fill("100");
  await run(page);
  await shownRunId(page);
  // 1000 - 100Pp = -200 + 100Pp: sellers keep 6, buyers pay 12, 400 are sold.
  const results = page.getByRole("region", { name: "Results" });
  await expect(results.getByTestId("after-producer_price")).toHaveText("6");
  await expect(results.getByTestId("after-consumer_price")).toHaveText("12");

  await page.getByLabel("Policy", { exact: true }).selectOption("minimum_wage");
  await run(page);
  await expect(page.getByTestId("why")).toContainText("hire 500 people when 800 want a job");
  await expect(results.getByTestId("after-government_balance")).toHaveText("0");
});

test("tax bands make the average rate differ from the marginal rate", async ({ page }) => {
  await page.goto("/foundations/economy/inequality");
  await page.getByLabel("Income tax").selectOption("bands");
  await run(page);
  await shownRunId(page);
  // The top group pays 0.2·15 + 0.4·20 = 11 of 45, which is 24.4%.
  await expect(page.getByTestId("why")).toContainText("24.4% of its income in tax, not 40%");
  await page.getByRole("tab", { name: "Tax rates (HL)" }).click();
  await expect(page.getByText(/Bands make them different/)).toBeVisible();
});

test("a class width groups the data, and a wrong one is refused in words", async ({ page }) => {
  await page.goto("/foundations/quant/descriptive");
  await page.getByLabel("Class width").fill("0");
  await run(page);
  await expect(page.getByText("Enter a number above 0, or leave it empty")).toBeVisible();
  await page.getByLabel("Class width").fill("10");
  await run(page);
  await shownRunId(page);
  // 12…18 (5), 20…24 (4), 41 (1): (5·15 + 4·25 + 45)/10 = 22.
  await page.getByRole("tab", { name: "Histogram" }).click();
  await expect(page.getByText(/the mean would be about 22\./)).toBeVisible();
  await page.getByRole("tab", { name: "Cumulative frequency" }).click();
  await expect(page.getByText(/Go across from a quarter/)).toBeVisible();
});
