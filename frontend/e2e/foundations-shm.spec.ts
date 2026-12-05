import { expect, test, type Page } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for IB Foundations P5 (simple harmonic motion, IB C.1). Expected values are worked
// by hand, never read back from the page:
// - default spring: m = 0.5 kg, k = 20 N/m, x₀ = 0.1 m -> ω = √40 = 6.32456 rad/s,
//   T = 2π/√40 = 0.993459 s, ω²x₀ = 4 m/s², E = ½kx₀² = 0.1 J;
// - large-angle pendulum preset: l = 1 m, g = 9.81 N/kg, θ₀ = 60° -> T = 2π√(1/9.81) = 2.00607 s;
//   the exact period is 1.07318 times that (the tabulated factor for 60°), 2.15287 s.

const results = (page: Page) => page.getByRole("region", { name: "Results" });

async function rowText(page: Page, label: RegExp): Promise<string> {
  return (await results(page).getByRole("row", { name: label }).first().textContent())!;
}

test("the Physics page leads to the SHM module", async ({ page }) => {
  await page.goto("/foundations/physics");
  await page.getByRole("link", { name: "Open Simple harmonic motion" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Simple harmonic motion" }),
  ).toBeVisible();
});

test("default spring: ω, T, a_max and E by hand; the motion animates", async ({ page }) => {
  await page.goto("/foundations/physics/shm");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Angular frequency/)).toContain("6.32456 rad/s");
  expect(await rowText(page, /^Period/)).toContain("0.993459 s");
  expect(await rowText(page, /^Largest acceleration/)).toContain("4 m/s²");
  expect(await rowText(page, /^Total energy/)).toContain("0.1 J");
  await expect(page.getByTestId("scene")).toBeVisible();
  await expect(page.getByRole("img", { name: /^Acceleration against displacement/ })).toBeVisible();
});

test("large-angle pendulum: SHM period against the exact period", async ({ page }) => {
  await page.goto("/foundations/physics/shm");
  await page.getByRole("button", { name: "pendulum large angle", exact: true }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Period/)).toContain("2.00607 s");
  expect(await rowText(page, /^Exact period/)).toContain("2.15287 s");
  await expect(page.getByTestId("run-note").filter({ hasText: "not SHM" })).toBeVisible();
});
