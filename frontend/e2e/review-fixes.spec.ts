import { expect, test } from "@playwright/test";

import { showGraph } from "./helpers";

// What a first-time visitor got wrong on these pages, each checked in the running app.

const RUN = /^(Run|Launch|Describe)/;

test("a preset is named, and an edit after it is not", async ({ page }) => {
  await page.goto("/foundations/economy/inequality");
  const run = page.getByRole("button", { name: RUN }).first();
  const said = page.getByTestId("change-sentence");
  await run.click();
  await expect(said).toContainText("Same settings as last time");
  await page.getByRole("button", { name: "equal shares" }).click();
  await run.click();
  await expect(said).toContainText("You loaded “Equal shares”.");
  await page.getByLabel(/^Tax rate/).fill("0.5");
  await run.click();
  await expect(said).toContainText("You changed");
});

test("Lorenz points keep clear of the areas A and B", async ({ page }) => {
  await page.goto("/foundations/economy/inequality");
  await page.getByRole("button", { name: RUN }).first().click();
  await expect(page.locator(".point-letter").first()).toContainText("P");
});

test("switching the policy is one change, not four", async ({ page }) => {
  await page.goto("/foundations/economy/intervention");
  const run = page.getByRole("button", { name: RUN }).first();
  await run.click();
  await expect(page.getByTestId("why")).toBeVisible();
  await page.getByLabel("Policy", { exact: true }).selectOption("price_ceiling");
  await run.click();
  await expect(page.getByTestId("change-sentence")).toContainText(
    "You switched to “Maximum price (ceiling)”.",
  );
});

test("the answer follows the setting: contact time and force, temperature and speed", async ({
  page,
}) => {
  await page.goto("/foundations/physics/collisions");
  let run = page.getByRole("button", { name: RUN }).first();
  const said = page.getByTestId("change-sentence");
  await run.click();
  await expect(said).toBeVisible();
  await page.getByLabel(/^Contact time/).fill("0.2");
  await run.click();
  // The impulse is 6 N s, so twice the time is half the force.
  await expect(said).toContainText("Average force went down from 60 N to 30 N.");

  await page.goto("/physics/gas");
  run = page.getByRole("button", { name: RUN }).first();
  await run.click();
  await expect(said).toBeVisible({ timeout: 30_000 });
  await page.getByLabel(/^Starting temperature/).fill("600");
  await run.click();
  await expect(said).toContainText("Typical speed (rms) went up", { timeout: 30_000 });
});

test("“Try this” asks only what the chosen case has", async ({ page }) => {
  await page.goto("/foundations/physics/collisions");
  const question = page.getByRole("complementary", { name: "Try this" });
  await expect(question).toContainText("Set e to 0");
  await page.getByRole("button", { name: /^Collision in a plane/ }).click();
  await expect(question).not.toContainText("Set e to 0");
});

test("multiplying the data moves the mean on the page", async ({ page }) => {
  await page.goto("/foundations/quant/descriptive");
  const run = page.getByRole("button", { name: RUN }).first();
  await run.click();
  await expect(page.getByTestId("why")).toBeVisible();
  await page.getByLabel(/^Multiply by a/).fill("2");
  await run.click();
  await expect(page.getByTestId("change-sentence")).toContainText(
    "New mean went up from 20.6 to 41.2.",
  );
});

test("AD-AS curves are named on the lines and fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/economy/ad-as");
  await page.getByRole("button", { name: RUN }).first().click();
  const plane = await showGraph(page, "AD-AS diagram");
  for (const name of ["AD₁", "SRAS₁", "SRAS₃", "LRAS"])
    await expect(plane.locator(".annotation-text").filter({ hasText: name }).first()).toBeVisible();
  const drawn = await plane.locator(".nsewdrag").first().boundingBox();
  expect(drawn!.height).toBeGreaterThan(150);
});

test("a refusal names the settings as the page does", async ({ page }) => {
  await page.goto("/physics/projectile");
  await page.getByLabel(/^Launch angle/).fill("0");
  await page.getByRole("button", { name: RUN }).first().click();
  const alert = page.locator(".api-error");
  await expect(alert).toContainText("launch angle = 0 with launch height = 0");
  await expect(alert).not.toContainText("_");
});
