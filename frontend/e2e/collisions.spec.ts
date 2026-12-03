import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { logRow, shownRunId } from "./helpers";

// Full stack for collisions on a line (roadmap 4.1): browser -> Next.js -> FastAPI -> the
// event-driven engine -> SQLite. Expected values are closed forms worked here by hand, never read
// back from the page.
//
// GALPERIN (docs/plans/ROADMAP_4_1_PLAN.md R3): a block m1 at rest between a wall and a heavier
// block m2 = 100^n m1, all collisions elastic, makes ceil(pi / theta) - 1 collisions in all (wall
// bounces included), theta = arctan(sqrt(m1 / m2)). For m2 = 100 m1: theta = arctan(0.1) =
// 0.0996687 rad, pi / theta = 31.52, ceil = 32, so 31. For m2 = 10^6 m1: theta = arctan(0.001) =
// 0.00099999967, pi / theta = 3141.59, ceil = 3142, so 3141.
//
// INELASTIC PAIR (R1): m1 = 2, w1 = 1, x0 = 0, v1 = 3 and m2 = 1, w2 = 0.5, x0 = 4, v2 = -1,
// e = 0.5 (backend/src/simforge/physics/collisions/schemas.py, PRESETS). Gap = 4 - (0 + 1) = 3 m,
// closing speed c = 4 m/s, so t = 3 / 4 = 0.75 s. mu = 2/3, dKE = -1/2 mu (1 - e^2) c^2 =
// -1/2 (2/3)(0.75)(16) = -4 J. P = 2 (3) + 1 (-1) = 5 kg m/s, M = 3, so v1' = (5 - 1 (0.5)(4)) / 3
// = 1 and v2' = (5 + 2 (0.5)(4)) / 3 = 3 m/s; impulse on block 1 = 2 (1 - 3) = -4 N s;
// KE0 = 9.5 J, KE_end = 5.5 J. They separate (1 < 3), so there is exactly one collision.

const region = (page: Page, name: string) => page.getByRole("region", { name });
const results = (page: Page) => region(page, "Results");

/** The text in the value cell beside a Results label. */
async function valueText(page: Page, label: string): Promise<string> {
  const dd = results(page).getByText(label, { exact: true }).locator("xpath=following-sibling::dd");
  return (await dd.first().textContent())!;
}

/** The numbers in a value cell, in order (units and arrows ignored). */
async function numbersIn(page: Page, label: string): Promise<number[]> {
  const text = await valueText(page, label);
  return (text.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) ?? []).map(Number);
}

async function runPreset(page: Page, name: string) {
  await page.goto("/physics/collisions");
  await page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "Run simulation" }).click();
  return shownRunId(page);
}

test("the page is reached from the nav link", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Collisions" })
    .click();
  await expect(page).toHaveURL(/\/physics\/collisions$/);
  await expect(page.getByRole("heading", { level: 1, name: /Collisions on a line/ })).toBeVisible();
  // One button per server preset (the ids of PRESETS, underscores as spaces).
  for (const name of [
    "equal masses",
    "newtons cradle",
    "pi billiard 100",
    "inelastic pair",
    "three body collapse",
  ]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
});

test("pi billiard at 1 : 100 makes 31 collisions (Galperin) and the momentum bookkeeping balances", async ({
  page,
}) => {
  await runPreset(page, "pi billiard 100");

  expect(Number(await valueText(page, "Collisions (all kinds)"))).toBe(31);

  // P0 = 1 (0) + 100 (-1) = -100 kg m/s; KE0 = 1/2 (100)(1) = 50 J. All collisions are elastic,
  // so KE_end = 50 J, and pair collisions keep the total momentum, so only the wall changes it:
  // P_end - P0 = the sum of the wall impulses. The page shows 8 significant figures (rounding
  // at most 5e-8 relative to ~100, so 5e-6 abs per value): 1e-4 abs covers the sum of three.
  const [p0, pEnd] = await numbersIn(page, "Momentum P₀ → P_end");
  const [wall] = await numbersIn(page, "Σ wall impulses");
  const [ke0, keEnd] = await numbersIn(page, "Kinetic energy KE₀ → KE_end");
  expect(p0).toBe(-100);
  expect(Math.abs(pEnd! - p0! - wall!)).toBeLessThan(1e-4);
  expect(ke0).toBe(50);
  expect(Math.abs(keEnd! - 50)).toBeLessThan(1e-4);

  const validation = region(page, "Validation");
  for (const id of ["CL-C1", "CL-C2", "CL-C3", "CL-C4"]) {
    await expect(validation.getByTestId(`check-${id}`)).toContainText("Pass");
  }
  // 31 collisions are all drawn frame by frame: no warning, and the scene counts to 31.
  const vis = region(page, "Visualisation");
  await expect(vis.locator(".chart .main-svg").first()).toBeVisible();
  await expect(vis.locator(".chart")).toHaveCount(2);
  await vis.getByRole("slider", { name: "Time" }).press("End");
  await expect(vis.getByTestId("scene-caption")).toContainText("Collisions so far: 31 of 31");
  await expect(vis.getByTestId("scene-caption")).not.toContainText("may skip collisions");
  await expect(vis.getByTestId("left-wall")).toBeVisible();
  await expect(vis.getByTestId("right-wall")).toHaveCount(0);
});

test("pi billiard at 1 : 10^6 makes 3141 collisions and warns the frames may skip some", async ({
  page,
}) => {
  await runPreset(page, "pi billiard 1000000");
  expect(Number(await valueText(page, "Collisions (all kinds)"))).toBe(3141);
  // Only the first rows are drawn in the table, and the page says so.
  await expect(results(page).getByText(/The first 50 of 3141/)).toBeVisible();
  await expect(
    results(page).getByRole("table", { name: "Collisions" }).getByRole("row"),
  ).toHaveCount(51);
  const vis = region(page, "Visualisation");
  await vis.getByRole("slider", { name: "Time" }).press("End");
  await expect(vis.getByTestId("scene-caption")).toContainText("may skip collisions");
});

test("the inelastic pair shows the energy lost, -1/2 mu (1 - e^2) c^2 = -4 J, in the table", async ({
  page,
}) => {
  await runPreset(page, "inelastic pair");

  expect(Number(await valueText(page, "Collisions (all kinds)"))).toBe(1);
  const table = results(page).getByRole("table", { name: "Collisions" });
  const cells = table.getByRole("row").nth(1).getByRole("cell");
  await expect(cells.nth(1)).toHaveText("0.75"); // t
  await expect(cells.nth(3)).toHaveText("1-2"); // the pair
  await expect(cells.nth(4)).toHaveText("-4"); // impulse on block 1, N s
  await expect(cells.nth(5)).toHaveText("-4"); // dKE, J
  await expect(cells.nth(6)).toHaveText("1, 3"); // velocities after, m/s

  expect(await numbersIn(page, "Σ ΔKE of the collisions")).toEqual([-4]);
  expect(await numbersIn(page, "Kinetic energy KE₀ → KE_end")).toEqual([9.5, 5.5]);
  expect(await numbersIn(page, "Momentum P₀ → P_end")).toEqual([5, 5]);
  expect(await valueText(page, "Final velocities")).toMatch(/^1, 3 m\/s$/);
  await expect(results(page).getByTestId("collapse-label")).toHaveCount(0);
  for (const id of ["CL-C1", "CL-C2", "CL-C3", "CL-C4"]) {
    await expect(region(page, "Validation").getByTestId(`check-${id}`)).toContainText("Pass");
  }
});

test("equal masses, elastic: the velocities are exchanged (R2), with no energy lost", async ({
  page,
}) => {
  // Preset: m = 1 each, v = (2, 0) (schemas.py PRESETS): the blocks exchange velocities.
  await runPreset(page, "equal masses");
  expect(Number(await valueText(page, "Collisions (all kinds)"))).toBe(1);
  const cells = results(page)
    .getByRole("table", { name: "Collisions" })
    .getByRole("row")
    .nth(1)
    .getByRole("cell");
  await expect(cells.nth(5)).toHaveText("0"); // dKE
  await expect(cells.nth(6)).toHaveText("0, 2");
});

test("the collapse label appears for the three-body preset (e = 0.05 < 7 - 4 sqrt 3) and not for e = 1", async ({
  page,
}) => {
  await runPreset(page, "three body collapse");
  await expect(results(page).getByTestId("collapse-label")).toBeVisible();
  await expect(results(page).getByTestId("collapse-label")).toContainText(/heuristic/i);

  await runPreset(page, "equal masses");
  await expect(results(page).getByTestId("collapse-label")).toHaveCount(0);
});

test("the CSV downloads hold the events and the samples, made in the browser", async ({ page }) => {
  await runPreset(page, "inelastic pair");

  const eventsDownload = page.waitForEvent("download");
  await results(page)
    .getByRole("button", { name: /^Download collisions/ })
    .click();
  const eventsCsv = await eventsDownload;
  expect(eventsCsv.suggestedFilename()).toMatch(
    /^physics\.collisions\.line_[0-9a-f]{8}_events\.csv$/,
  );
  const ev = (await readFile((await eventsCsv.path())!, "utf8")).trim().split(/\r?\n/);
  expect(ev).toHaveLength(2); // the header and the one collision
  // Units from the backend's UNITS (model.py): s, N s, J, m/s, kg m/s.
  expect(ev[0]).toContain("[s]");
  expect(ev[0]).toContain("[N s]");
  expect(ev[0]).toContain("[J]");
  expect(ev[0]).toContain("[m/s]");
  expect(ev[0]).toContain("[kg m/s]");
  // The row holds the hand-worked numbers: t = 0.75, kind pair, impulse -4, dKE -4, v' = (1, 3),
  // P = 5 (full precision: compared within 1e-9, the rounding of a few operations).
  const row = ev[1]!.split(",");
  expect(row).toContain("pair");
  const nums = row.filter((c) => c !== "pair" && c !== "no" && c !== "yes").map(Number);
  // t, block (1), impulse, dKE, v1', v2', P
  const expected = [0.75, 1, -4, -4, 1, 3, 5];
  expect(nums).toHaveLength(expected.length);
  expected.forEach((v, i) => expect(Math.abs(nums[i]! - v)).toBeLessThan(1e-9));

  const samplesDownload = page.waitForEvent("download");
  await results(page)
    .getByRole("button", { name: /^Download positions and velocities/ })
    .click();
  const samplesCsv = await samplesDownload;
  expect(samplesCsv.suggestedFilename()).toMatch(
    /^physics\.collisions\.line_[0-9a-f]{8}_samples\.csv$/,
  );
  const sm = (await readFile((await samplesCsv.path())!, "utf8")).trim().split(/\r?\n/);
  // The even grid of 401 samples on [0, 4], joined with the event time unless it is already
  // on the grid (0.75 = 75 x 0.01): 401 or 402 data rows.
  expect(sm.length - 1).toBeGreaterThanOrEqual(401);
  expect(sm.length - 1).toBeLessThanOrEqual(402);
  // t, x1, x2, v1, v2: five columns, positions in m and velocities in m/s.
  expect(sm[0]!.split(",")).toHaveLength(5);
  expect(sm[0]).toContain("[m]");
  expect(sm[0]).toContain("[m/s]");
  const first = sm[1]!.split(",").map(Number);
  [0, 0, 4, 3, -1].forEach((v, i) => expect(Math.abs(first[i]! - v)).toBeLessThan(1e-12));
  // At T = 4: x1 = 2.25 + 1 (4 - 0.75) = 5.5, x2 = 3.25 + 3 (4 - 0.75) = 13, v' = (1, 3).
  const last = sm[sm.length - 1]!.split(",").map(Number);
  [4, 5.5, 13, 1, 3].forEach((v, i) => expect(Math.abs(last[i]! - v)).toBeLessThan(1e-9));
});

test("a saved run reopens from the experiment log with ?run= and its inputs", async ({ page }) => {
  await page.goto("/physics/collisions");
  await page.getByRole("button", { name: "inelastic pair", exact: true }).click();
  // Values no other test uses (the gap stays positive: block 2 starts at 4.3 > 0 + 1).
  const inputs: Record<string, string> = {
    "#field-b1-mass": "2.3",
    "#field-b1-v0": "3.7",
    "#field-b2-mass": "1.7",
    "#field-b2-x0": "4.3",
    "#field-restitution": "0.35",
    "#field-duration": "3.5",
    "#field-n_samples": "53",
  };
  for (const [sel, value] of Object.entries(inputs)) await page.locator(sel).fill(value);
  await page.locator("#field-left_wall").fill("-1.5");
  await page.getByRole("button", { name: "Run simulation" }).click();
  const runId = await shownRunId(page);

  await page.getByRole("link", { name: "Experiments" }).click();
  await page.getByRole("button", { name: "Physics" }).click();
  const row = logRow(page, runId);
  await expect(row).toContainText("physics.collisions.line");
  await row.getByRole("link", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`/physics/collisions\\?run=${runId}`));
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  for (const [sel, value] of Object.entries(inputs)) {
    await expect(page.locator(sel)).toHaveValue(value);
  }
  await expect(page.locator("#field-left_wall")).toHaveValue("-1.5");
  await expect(page.locator("#field-right_wall")).toHaveValue("");
  // The untouched fields come back too (preset values: block 2 mass is 1.7 here, block 1 width 1).
  await expect(page.locator("#field-b1-width")).toHaveValue("1");
  await expect(page.locator("#field-b2-width")).toHaveValue("0.5");
  // Nothing runs until the user presses Run.
  await expect(results(page).getByText("Collisions (all kinds)")).toHaveCount(0);
});

test("a refused request shows the server's reason (overlapping blocks)", async ({ page }) => {
  await page.goto("/physics/collisions");
  // Block 2 starts inside block 1 (gap = 0.5 - (0 + 1) < 0): the backend's validator refuses it.
  await page.locator("#field-b2-x0").fill("0.5");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /apart|gap/i })).toBeVisible();
});

test("add and remove blocks: at most four rows, and a four-block run completes", async ({
  page,
}) => {
  await page.goto("/physics/collisions");
  await page.getByRole("button", { name: "Add a block" }).click();
  await page.getByRole("button", { name: "Add a block" }).click();
  await expect(page.getByRole("button", { name: "Add a block" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Block 4" })).toBeVisible();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await shownRunId(page);
  await expect(results(page).getByText("Collisions (all kinds)")).toBeVisible();
  await page.getByRole("button", { name: "Remove block 4" }).click();
  await expect(page.getByRole("group", { name: "Block 4" })).toHaveCount(0);
});
