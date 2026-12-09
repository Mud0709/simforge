import { expect, test, type Page } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for IB Foundations P9 (gravitational fields and circular orbits, IB D.1).
// Expected values are worked by hand from the closed forms with G = 6.6743e-11 (CODATA 2018),
// never read back from the page:
// - default orbit: M = 5.972e24 kg, r = 6.791e6 m -> GM = 3.98589e14 m³/s²;
//   g = GM/r² = 8.64287 N/kg, v = √(GM/r) = 7661.18 m/s, T = 2π√(r³/GM) = 5569.52 s;
//   at the surface R = 6.371e6 m: g = 9.81997 N/kg, escape speed √(2GM/R) = 11186.0 m/s.
// - Earth-Moon line: d = 3.844e8 m, M₂/M₁ = 7.346e22/5.972e24 -> x₀ = d/(1 + √(M₂/M₁))
//   = 3.46023e8 m from Earth's centre.

const results = (page: Page) => page.getByRole("region", { name: "Results" });

async function rowText(page: Page, label: RegExp): Promise<string> {
  return (await results(page).getByRole("row", { name: label }).first().textContent())!;
}

test("the Physics page leads to the orbits module", async ({ page }) => {
  await page.goto("/foundations/physics");
  await page.getByRole("link", { name: "Open Gravitational fields and circular orbits" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Gravitational fields and circular orbits" }),
  ).toBeVisible();
});

test("default orbit: g, speed, period and escape speed by hand; orbit animates", async ({
  page,
}) => {
  await page.goto("/foundations/physics/gravity");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Field strength at the orbit/)).toContain("8.64287 N/kg");
  expect(await rowText(page, /^Orbital speed √/)).toContain("7661.18 m/s");
  expect(await rowText(page, /^Period/)).toContain("5569.52 s");
  expect(await rowText(page, /^Field strength at the surface/)).toContain("9.81997 N/kg");
  expect(await rowText(page, /^Escape speed from the surface/)).toContain("11186 m/s");
  await expect(page.getByTestId("scene")).toBeVisible();
  await expect(page.getByRole("img", { name: /^Kepler's third law: T² against r³/ })).toBeVisible();
});

test("field between Earth and Moon: the null point by hand", async ({ page }) => {
  await page.goto("/foundations/physics/gravity");
  await page.getByRole("button", { name: "earth moon line", exact: true }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Null point/)).toContain("3.46023e8 m");
  await expect(page.getByRole("img", { name: /^Resultant field on the line/ })).toBeVisible();
});
