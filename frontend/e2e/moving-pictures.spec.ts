import { expect, test, type Page } from "@playwright/test";

import { runSaved, showGraph } from "./helpers";

// Full stack for the pages with a picture of their own: browser -> Next.js -> FastAPI -> model.
// Expected values are worked out by hand here, never read back from the page.

const run = (page: Page) => runSaved(page, page.getByRole("button", { name: "Run", exact: true }));
const result = (page: Page, label: string) =>
  page.getByRole("table", { name: "Results" }).getByRole("row", { name: new RegExp(`^${label}`) });
const end = (page: Page) => page.getByRole("slider", { name: "Time" }).press("End");

test("pendulum: from 90° a swing takes 18% longer, and the bob is drawn where the run says", async ({
  page,
}) => {
  await page.goto("/physics/pendulum");
  await page.getByRole("button", { name: "Level with the pivot" }).click();
  await run(page);
  // K(sin 45°)·2/π = 1.18034, the lemniscate constant; T₀ = 2π√(1/9.81) = 2.00607 s.
  await expect(page.getByTestId("why")).toContainText("18% longer than the 2.01 s");
  await expect(result(page, "Real swing ÷ small-swing formula")).toContainText("1.18034");
  await expect(page.getByTestId("bob")).toBeVisible();
  await showGraph(page.getByRole("region", { name: "Visualisation" }), /^Time for one swing/);

  // Mass cancels: ten times the mass gives the same time.
  await page.getByLabel("Mass of the bob").first().fill("2");
  await run(page);
  await expect(page.getByText(/You changed mass of the bob from 0\.2 kg to 2 kg/)).toBeVisible();
  await expect(result(page, "Time for one swing")).toContainText("2.36784");
});

test("π collisions: 3, 31 and 314, counted in the picture", async ({ page }) => {
  await page.goto("/physics/collisions/pi");
  for (const [preset, count] of [
    ["Equal blocks", "3"],
    ["A hundred times heavier", "31"],
    ["Ten thousand times heavier", "314"],
  ] as const) {
    await page.getByRole("button", { name: preset }).click();
    await run(page);
    await expect(page.getByTestId("why")).toContainText(`collide ${count} times`);
    await end(page);
    await expect(page.getByTestId("count")).toHaveText(count);
  }
});

test("charged particle: r = mv/qB, and an electron turns the other way", async ({ page }) => {
  await page.goto("/physics/charged-particle");
  await run(page);
  // 1.007276 u × 10⁶ m/s ÷ (e × 0.5 T) = 1.67262e-27e6 / 8.01088e-20 = 0.0208794 m.
  await expect(result(page, "Radius")).toContainText("0.0208794 m");
  await expect(result(page, "Way round")).toContainText("clockwise");
  await page.getByRole("button", { name: "Electron" }).click();
  await run(page);
  await expect(result(page, "Way round")).toContainText("anticlockwise");
});

test("drag comparison: no air is the textbook range, and both kinds of drag fall short", async ({
  page,
}) => {
  await page.goto("/physics/projectile/drag-comparison");
  await run(page);
  // v²/g = 900 / 9.81 = 91.7431 m at 45°.
  await expect(result(page, "No air: range")).toContainText("91.7431 m");
  await end(page);
  const reach = async (air: string) =>
    Number(await page.getByTestId(`ball-${air}`).getAttribute("data-x"));
  expect(await reach("none")).toBeCloseTo(91.7431, 3);
  expect(await reach("linear")).toBeLessThan(await reach("quadratic"));
  expect(await reach("quadratic")).toBeLessThan(await reach("none"));
});

test("the simple harmonic motion page draws a pendulum as a pendulum", async ({ page }) => {
  await page.goto("/foundations/physics/shm");
  await page.getByRole("button", { name: "pendulum large angle" }).click();
  await run(page);
  await expect(page.getByTestId("bob")).toBeVisible();
  await page.getByRole("link", { name: "Swing a pendulum as far as you like" }).click();
  await expect(page).toHaveURL(/\/physics\/pendulum$/);
});

test("three stars: the eight takes a year, and one star moved 5% ends it after 7 loops", async ({
  page,
}) => {
  await page.goto("/physics/three-body");
  await run(page);
  // 6.32591398 / 2π Gaussian years of 365.256898 days = 1.00682 years of 365.25 days.
  await expect(result(page, "Time for one loop")).toContainText("1.00682 years");
  await end(page);
  // After whole loops star 1 is back at its start, 0.97000436 au out along the eight.
  const x = Number(await page.getByTestId("star-1").getAttribute("data-x"));
  expect(x).toBeCloseTo(0.97000436, 6);

  await page.getByRole("button", { name: "Big nudge" }).click();
  await run(page);
  await expect(page.getByTestId("why")).toContainText("for 7 loops, then left it");
  await expect(page.getByTestId("why").locator(".point-letter")).toHaveText([/A/]);
});

test("wind: a headwind shortens the throw but not its time in the air", async ({ page }) => {
  await page.goto("/physics/projectile");
  await page
    .getByLabel(/^Wind behind the ball/)
    .first()
    .fill("-10");
  await runSaved(page, page.getByRole("button", { name: "Launch", exact: true }));
  await expect(page.getByTestId("wind")).toHaveText("Headwind 10 m/s");
  await expect(page.getByTestId("why")).toContainText("in the air for just as long");
  await end(page);
  await expect(page.getByTestId("range-mark")).toContainText("30.6 m");
});
