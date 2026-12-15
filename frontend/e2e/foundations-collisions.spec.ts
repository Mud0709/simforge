import { expect, test, type Page } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for IB Foundations P3 (Track A2): /foundations -> the Physics page -> the module,
// then browser -> Next.js -> FastAPI -> the core formulas -> SQLite. Expected values are worked
// by hand (plan TRACK_A_A2, "Before deciding" 4), never read back from the page:
// - default: m = (1, 3), u = (4, 0), e = 1 -> v = (-2, 2); Ek 8 J before and after;
// - perfectly inelastic preset: m = (2, 3), u = (5, 0) -> both 2 m/s; Ek 25 -> 10 J, 15 J lost;
// - explosion preset: m = (1, 3) from rest, v1 = -3 -> v2 = 1, 6 J released.

const results = (page: Page) => page.getByRole("region", { name: "Results" });

async function rowText(page: Page, label: RegExp): Promise<string> {
  return (await results(page).getByRole("row", { name: label }).first().textContent())!;
}

test("the Foundations index leads to the momentum module", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "IB Foundations" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Simulations for the IB syllabus" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open Physics" }).click();
  await expect(page.getByText("IB A.2 (1-D SL, 2-D HL), energy from A.3")).toBeVisible();
  await page.getByRole("link", { name: "Open Momentum, impulse and collisions" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Momentum, impulse and collisions" }),
  ).toBeVisible();
});

test("default elastic collision: velocities by hand, energy kept, animation plays", async ({
  page,
}) => {
  await page.goto("/foundations/physics/collisions");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Velocity v₁ after/)).toContain("-2 m/s");
  expect(await rowText(page, /^Velocity v₂ after/)).toContain("2 m/s");
  expect(await rowText(page, /^Kinetic energy after/)).toContain("8 J");
  await expect(results(page).getByTestId("outcome")).toContainText("Elastic");
  await expect(page.getByTestId("scene")).toBeVisible();
  await expect(page.getByRole("button", { name: /play/i }).first()).toBeVisible();
});

test("perfectly inelastic and explosion presets: energy lost and released", async ({ page }) => {
  await page.goto("/foundations/physics/collisions");
  await page.getByRole("button", { name: "perfectly inelastic", exact: true }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Change in kinetic energy/)).toContain("-15 J");
  await page.getByRole("button", { name: "explosion from rest", exact: true }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(results(page).getByTestId("outcome")).toContainText("Explosion");
  expect(await rowText(page, /^Change in kinetic energy/)).toContain("6 J");
  expect(await rowText(page, /^Velocity v₂ after/)).toContain("1 m/s");
});

test("HL 2-D: the right-angle example is elastic and the vector diagram is drawn", async ({
  page,
}) => {
  await page.goto("/foundations/physics/collisions");
  await page.getByRole("button", { name: "glancing right angle", exact: true }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Velocity v₂ after/)).toContain("(2, -2) m/s");
  await expect(results(page).getByTestId("outcome")).toContainText("Elastic");
  await expect(page.getByRole("img", { name: /^Momentum vectors, tip to tail/ })).toBeVisible();
});
