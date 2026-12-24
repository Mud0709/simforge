import { expect, test, type Page } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for IB Foundations P1 (kinematics and motion graphs, IB A.1). Expected values are
// worked by hand, never read back from the page:
// - default line: u = 4 m/s, a = −2 m/s², T = 5 s -> v = −6 m/s, s = −5 m, turns at t = 2 s,
//   13 m travelled; the area under v-t is −5 m and the gradient of s-t at 2.5 s is −1 m/s;
// - "off a cliff" preset: 20 m/s horizontally from 45 m with g = 9.81 -> t = √(90/9.81)
//   = 3.02891 s, range 20t = 60.5783 m.

const results = (page: Page) => page.getByRole("region", { name: "Results" });

async function rowText(page: Page, label: RegExp): Promise<string> {
  return (await results(page).getByRole("row", { name: label }).first().textContent())!;
}

test("the Physics page leads to the kinematics module", async ({ page }) => {
  await page.goto("/foundations/physics");
  await page.getByRole("link", { name: "Kinematics and motion graphs" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Kinematics and motion graphs" }),
  ).toBeVisible();
});

test("default line motion: suvat, distance, area and gradient by hand", async ({ page }) => {
  await page.goto("/foundations/physics/kinematics");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Final velocity/)).toContain("-6 m/s");
  expect(await rowText(page, /^Displacement s/)).toContain("-5 m");
  expect(await rowText(page, /^Distance travelled/)).toContain("13 m");
  expect(await rowText(page, /^Area under/)).toContain("-5 m");
  expect(await rowText(page, /^Gradient of the s-t/)).toContain("-1 m/s");
  await expect(
    page.getByRole("figure", { name: /^Displacement, velocity and acceleration/ }),
  ).toBeVisible();
});

test("off a cliff: time of flight independent of speed, animation plays", async ({ page }) => {
  await page.goto("/foundations/physics/kinematics");
  await page.getByRole("button", { name: "Projectile", exact: true }).click();
  await page.getByRole("button", { name: "off a cliff", exact: true }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shownRunId(page);
  expect(await rowText(page, /^Time of flight/)).toContain("3.02891 s");
  expect(await rowText(page, /^Range/)).toContain("60.5783 m");
  await expect(page.getByTestId("scene")).toBeVisible();
});

test("the lesson sets up each step, answers the change it asks for and saves nothing", async ({
  page,
}) => {
  await page.goto("/foundations/physics/kinematics");
  const lesson = page.locator(".lesson");
  const run = page.locator(".lesson-run");
  const saves: unknown[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/kinematics/simulate")) saves.push(r.postDataJSON().save_experiment);
  });
  await page.getByRole("button", { name: "Show me how it works" }).click();
  await expect(lesson).toContainText("Step 1 of 5");
  await expect(page.getByLabel(/^Initial velocity/)).toHaveValue("3");
  await page.getByLabel(/^Initial velocity/).fill("-3");
  await run.click();
  await expect(lesson).toContainText("Minus means left");

  await page.getByRole("button", { name: "Next step" }).click();
  await expect(lesson).toContainText("Step 2 of 5");
  await expect(lesson).not.toContainText("Minus means left");
  // From rest at 2 m/s² for 5 s: v = 10 m/s.
  await page.getByRole("textbox", { name: /^Acceleration/ }).fill("2");
  await run.click();
  await expect(lesson).toContainText("it is 10\u00a0m/s");
  expect(saves).toEqual([false, false, false, false]);

  await page.getByRole("button", { name: "Leave the lesson" }).click();
  await expect(page.getByRole("button", { name: "Show me how it works" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Key numbers" })).toBeVisible();
});
