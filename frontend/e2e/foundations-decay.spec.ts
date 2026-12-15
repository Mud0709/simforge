import { expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for the IB decay lab (Track A, P10): browser -> Next.js -> FastAPI -> SQLite.
// Expected values are worked here, never read back from the page. Defaults: N0 = 1000,
// T½ = 10, 6 half-lives, 10 steps per half-life, 20 runs. The total left at one half-life over
// the 20 runs is Binomial(20,000, ½) exactly, so its mean (the total / 20) lies in the exact
// central 1 - 10⁻⁶ interval [9654, 10346] / 20 = [482.7, 517.3] for a correct model.
// 200 runs × 20 half-lives × 200 steps = 800,000 draws is over the limit of 100,000.

test("the defaults: runs, expected curve and band drawn; mean near 500; checks pass", async ({
  page,
}) => {
  await page.goto("/foundations/physics/decay");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  const vis = page.getByRole("region", { name: "Visualisation" });
  await expect(vis.locator(".chart .main-svg").first()).toBeVisible();
  await expect(vis.locator(".chart")).toHaveCount(2);
  const meanText = await page.getByTestId("mean-at-half-life").textContent();
  const mean = Number(meanText!.split("/")[0]!.trim());
  expect(mean).toBeGreaterThanOrEqual(482.7);
  expect(mean).toBeLessThanOrEqual(517.3);
  const validation = page.getByRole("region", { name: "Validation" });
  await expect(validation.locator(".check-status.pass").first()).toBeVisible();
  await expect(validation.locator(".check-status.fail")).toHaveCount(0);
});

test("a run over the work limit shows the server's reason", async ({ page }) => {
  await page.goto("/foundations/physics/decay");
  await page.getByLabel(/^Run for/).fill("20");
  await page.getByLabel(/^Steps per half-life/).fill("200");
  await page.getByLabel(/^Number of runs/).fill("200");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "over the limit" })).toBeVisible();
});

test("the Physics page links to the decay lab", async ({ page }) => {
  await page.goto("/foundations/physics");
  await page.getByRole("link", { name: "Open Radioactive decay as a random process" }).click();
  await expect(page).toHaveURL(/\/foundations\/physics\/decay$/);
});
