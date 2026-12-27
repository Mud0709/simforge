import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { drawsGraphs, logRow, navLink, shownRunId } from "./helpers";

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
  const dd = results(page)
    .getByText(label, { exact: true })
    .locator("xpath=ancestor-or-self::dt/following-sibling::dd");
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
  await (await navLink(page, "Physics", "Collisions")).click();
  await expect(page).toHaveURL(/\/physics\/collisions$/);
  await expect(page.getByRole("heading", { level: 1, name: /Collisions on a line/ })).toBeVisible();
  // One button per server preset (the ids of PRESETS, underscores as spaces).
  for (const name of [
    "equal masses",
    "Newton's cradle",
    "pi billiard, 1 : 100",
    "inelastic pair",
    "three body collapse",
  ]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
});

test("pi billiard at 1 : 100 makes 31 collisions (Galperin) and the momentum bookkeeping balances", async ({
  page,
}) => {
  await runPreset(page, "pi billiard, 1 : 100");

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
  await drawsGraphs(vis, 3);
  const scene = region(page, "Animation");
  await scene.getByRole("slider", { name: "Time" }).press("End");
  await expect(scene.getByTestId("scene-caption")).toContainText("Collisions so far: 31 of 31");
  await expect(scene.getByTestId("scene-caption")).not.toContainText("may skip collisions");
  await expect(scene.getByTestId("left-wall")).toBeVisible();
  await expect(scene.getByTestId("right-wall")).toHaveCount(0);
});

test("pi billiard at 1 : 10^6 makes 3141 collisions and warns the frames may skip some", async ({
  page,
}) => {
  await runPreset(page, "pi billiard, 1 : 1,000,000");
  expect(Number(await valueText(page, "Collisions (all kinds)"))).toBe(3141);
  // Only the first rows are drawn in the table, and the page says so.
  await expect(results(page).getByText(/The first 50 of 3141/)).toBeVisible();
  await expect(
    results(page).getByRole("table", { name: "Collisions" }).getByRole("row"),
  ).toHaveCount(51);
  const scene = region(page, "Animation");
  await scene.getByRole("slider", { name: "Time" }).press("End");
  await expect(scene.getByTestId("scene-caption")).toContainText("may skip collisions");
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
  await expect(row).toContainText("Collisions");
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
  // Its result is back too, with nothing pressed.
  expect(await shownRunId(page)).toBe(runId);
  await expect(results(page).getByText("Collisions (all kinds)")).toBeVisible();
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

// ---------------------------------------------------------------------------------------------
// Discs in a box (roadmap 4.2): their own page. Expected values are closed forms
// worked here by hand (docs/plans/ROADMAP_4_2_PLAN.md R1, R2, R4), never read back from the page.
//
// NINETY (R2, preset ninety_degrees): m = 1, R = 0.5 (sigma = 1), e = 1, disc 1 at (1, 2.5) with
// v = (2, 0), disc 2 at (4, 2) at rest, box 8 x 5, T = 2.5. Contact when (3 - 2t)^2 + 0.25 = 1,
// so t = 3/2 - sqrt(3)/4 = 1.0669873 s. n = (sqrt(3)/2, -1/2), v . n = sqrt(3), so (equal masses)
// v2' = (3/2, -sqrt(3)/2) and v1' = (1/2, sqrt(3)/2): v1' . v2' = 3/4 - 3/4 = 0, 90 degrees. Neither
// disc reaches a wall by T = 2.5 (disc 2 ends at (6.15, 0.76), disc 1 at (3.85, 3.74), both inside
// the 0.5 m margin), so this is the only collision.
//
// HEAD ON (R1 for the first collision, R4 for the rest): m1 = 1 at x = 1 with v = 2 and m2 = 2 at
// x = 4 with v = -1 (R = 0.5, e = 0.8): P = 1 (2) + 2 (-1) = 0. The gap edge to edge is
// (4 - 0.5) - (1 + 0.5) = 2 m and the closing speed 3 m/s, so t = 2/3 s; then
// v1' = (P + m2 e (v2 - v1)) / M = 2 (0.8)(-3) / 3 = -1.6 and v2' = (P + m1 e (v1 - v2)) / M
// = 0.8 m/s. The rest of the run (wall bounces and more collisions) is compared with the line view.
const S3 = Math.sqrt(3);
const T_NINETY = 1.5 - S3 / 4;

const openDiscs = async (page: Page) => {
  await page.goto("/physics/collisions/discs");
};

async function runDiscsPreset(page: Page, name: string) {
  await openDiscs(page);
  await page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "Run simulation" }).click();
  return shownRunId(page);
}

/** Every number in a text, in order. */
const allNumbers = (text: string): number[] =>
  (text.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) ?? []).map(Number);

/** The Collisions table's rows as [kind ("discs" and "blocks" both read as "pair"), t, bodies]. */
async function eventRows(page: Page): Promise<[string, number, string][]> {
  const rows = results(page).getByRole("table", { name: "Collisions" }).getByRole("row");
  const n = await rows.count();
  const out: [string, number, string][] = [];
  for (let r = 1; r < n; r++) {
    const cells = await rows.nth(r).getByRole("cell").allTextContents();
    out.push([cells[2]!.replace(/^(discs|blocks)/, "pair"), Number(cells[1]), cells[3]!]);
  }
  return out;
}

test("the blocks page links to the discs page, which links back", async ({ page }) => {
  await page.goto("/physics/collisions");
  await expect(page.getByRole("group", { name: "Block 1" })).toBeVisible();
  await page.locator('header.page-header a[href="/physics/collisions/discs"]').click();
  await expect(page.getByRole("group", { name: "Disc 1" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Block 1" })).toHaveCount(0);
  // One button per server preset (the ids of PRESETS, underscores as spaces).
  for (const name of [
    "ninety degrees",
    "head on",
    "wall bounce",
    "inelastic pair",
    "break",
    "box of eight",
  ]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await page.locator('header.page-header a[href="/physics/collisions"]').click();
  await expect(page.getByRole("group", { name: "Block 1" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Disc 1" })).toHaveCount(0);
});

test("discs: the 90 degree preset leaves the two discs at a right angle (v1 . v2 = 0), as R2 says", async ({
  page,
}) => {
  await runDiscsPreset(page, "ninety degrees");
  await expect(page.getByText(/90° apart/)).toBeVisible(); // the preset's note

  expect(Number(await valueText(page, "Collisions (all kinds)"))).toBe(1);
  // The page shows the angle to 8 significant figures, so 90 is shown with a resolution of
  // 1e-6 degrees (a rounding of at most 5e-7): 1e-6 covers it; the engine's own error is ~1e-14.
  const angle = (await numbersIn(page, "Angle between the final velocities"))[0]!;
  expect(Math.abs(angle - 90)).toBeLessThan(1e-6);
  // v1 . v2 is a sum of products of speeds of about 1 m/s: rounding leaves at most a few 1e-16,
  // and 1e-12 is far below the 0.75 m^2/s^2 of each term, so a wrong rule could not hide in it.
  const dot = (await numbersIn(page, "Final v₁ · v₂"))[0]!;
  expect(Math.abs(dot)).toBeLessThan(1e-12);

  // R2: v1' = (1/2, sqrt(3)/2), v2' = (3/2, -sqrt(3)/2). The page shows 6 significant figures
  // (a rounding of at most 5e-6 for values of 0.5 to 1.5): 1e-5 covers it.
  const v = allNumbers(await valueText(page, "Final velocities"));
  const expected = [0.5, S3 / 2, 1.5, -S3 / 2];
  expect(v).toHaveLength(4);
  expected.forEach((e, i) => expect(Math.abs(v[i]! - e)).toBeLessThan(1e-5));

  // The one collision: t = 3/2 - sqrt(3)/4 to 8 significant figures (rounding at most 5e-8).
  const rows = await eventRows(page);
  expect(rows).toHaveLength(1);
  expect(rows[0]![0]).toBe("pair");
  expect(rows[0]![2]).toBe("1-2");
  expect(Math.abs(rows[0]![1] - T_NINETY)).toBeLessThan(1e-7);

  // The bookkeeping is balanced and the collision between discs keeps P and L (CD-C1 to CD-C4).
  for (const id of ["CD-C1", "CD-C2", "CD-C3", "CD-C4"]) {
    await expect(region(page, "Validation").getByTestId(`check-${id}`)).toContainText("Pass");
  }
  // The paths and the bookkeeping are drawn; the scene counts the one collision and has no
  // warning (1 collision is drawn frame by frame).
  const vis = region(page, "Visualisation");
  await drawsGraphs(vis, 2);
  const scene = region(page, "Animation");
  await scene.getByRole("slider", { name: "Time" }).press("End");
  await expect(scene.getByTestId("scene-caption")).toContainText("Collisions so far: 1 of 1");
  await expect(scene.getByTestId("scene-caption")).not.toContainText("may skip collisions");
  await expect(scene.getByTestId("box")).toBeVisible();
  await expect(scene.getByTestId("disc-2")).toBeVisible();
});

test("discs: the head-on preset's table matches the line view's for the mapped blocks (R4)", async ({
  page,
}) => {
  await runDiscsPreset(page, "head on");
  const discsRows = await eventRows(page);
  const discsCount = Number(await valueText(page, "Collisions (all kinds)"));
  const discsWalls = Number(await valueText(page, "At the walls"));
  const discsV = allNumbers(await valueText(page, "Final velocities"));

  // R1 for the first collision: t = 2/3 s between the discs 1 and 2, kind pair. The page shows
  // 8 significant figures (rounding at most 5e-8): 1e-7 covers it.
  expect(discsRows[0]![0]).toBe("pair");
  expect(discsRows[0]![2]).toBe("1-2");
  expect(Math.abs(discsRows[0]![1] - 2 / 3)).toBeLessThan(1e-7);
  // All on one line: the discs' y velocities stay exactly 0 (the impulse is along x).
  expect(discsV).toHaveLength(4);
  expect([discsV[1], discsV[3]]).toEqual([0, 0]);

  // The line view with the mapped blocks: widths 2R = 1, left edges x - R = 0.5 and 3.5, the
  // walls at 0 and 8 (the box's width), e = 0.8, e_w = 1 (both defaults), duration 6.
  await page.goto("/physics/collisions");
  const inputs: Record<string, string> = {
    "#field-b1-mass": "1",
    "#field-b1-width": "1",
    "#field-b1-x0": "0.5",
    "#field-b1-v0": "2",
    "#field-b2-mass": "2",
    "#field-b2-width": "1",
    "#field-b2-x0": "3.5",
    "#field-b2-v0": "-1",
    "#field-left_wall": "0",
    "#field-right_wall": "8",
    "#field-restitution": "0.8",
    "#field-wall_restitution": "1",
    "#field-duration": "6",
  };
  for (const [sel, value] of Object.entries(inputs)) await page.locator(sel).fill(value);
  await page.getByRole("button", { name: "Run simulation" }).click();
  await shownRunId(page);
  const lineRows = await eventRows(page);
  const lineCount = Number(await valueText(page, "Collisions (all kinds)"));
  const lineWalls = Number(await valueText(page, "At the walls"));
  const lineV = allNumbers(await valueText(page, "Final velocities"));

  // The same events in the same order, the same walls, and the same times and final velocities.
  // 4.1 snaps contacts and takes gaps as x_j - x_i - w_i, 4.2 solves a quadratic and does not
  // snap, so the times differ by rounding only (about 1e-15 per event). The tables show 8
  // significant figures (at most 5e-8 each, 1e-7 for two): 1e-6 on a time, which a wrong
  // restitution or a missed wall (changes of order 0.1 s) could not hide in. The final
  // velocities are shown to 6 significant figures in the discs view (at most 5e-6 each): 1e-5.
  expect(lineCount).toBe(discsCount);
  expect(lineWalls).toBe(discsWalls);
  expect(lineRows.length).toBe(discsRows.length);
  discsRows.forEach(([kind, t, who], k) => {
    expect(lineRows[k]![0], `event ${k + 1} kind`).toBe(kind);
    expect(lineRows[k]![2], `event ${k + 1} bodies`).toBe(who);
    expect(Math.abs(lineRows[k]![1] - t), `event ${k + 1} time`).toBeLessThan(1e-6);
  });
  expect(lineV).toHaveLength(2);
  expect(Math.abs(lineV[0]! - discsV[0]!)).toBeLessThan(1e-5);
  expect(Math.abs(lineV[1]! - discsV[2]!)).toBeLessThan(1e-5);
});

test("discs: the CSV downloads hold the events and the samples, made in the browser", async ({
  page,
}) => {
  await runDiscsPreset(page, "ninety degrees");

  const eventsDownload = page.waitForEvent("download");
  await results(page)
    .getByRole("button", { name: /^Download collisions/ })
    .click();
  const eventsCsv = await eventsDownload;
  expect(eventsCsv.suggestedFilename()).toMatch(
    /^physics\.collisions\.discs_[0-9a-f]{8}_events\.csv$/,
  );
  const ev = (await readFile((await eventsCsv.path())!, "utf8")).trim().split(/\r?\n/);
  expect(ev).toHaveLength(2); // the header and the one collision
  expect(ev[0]!.split(",")).toHaveLength(14); // t, kind, 2 discs, 2 impulse, dKE, 4 v, 2 P, flag
  for (const unit of ["[s]", "[N s]", "[J]", "[m/s]", "[kg m/s]"]) expect(ev[0]).toContain(unit);
  // The row holds the hand-worked numbers of the header (full precision, so compared within 1e-9,
  // far above the rounding of a few operations): t, pair, discs 1 and 2, impulse on disc 1
  // (-3/2, sqrt(3)/2), dKE = 0, v1' = (1/2, sqrt(3)/2), v2' = (3/2, -sqrt(3)/2), P = (2, 0).
  const row = ev[1]!.split(",");
  expect(row[1]).toBe("pair");
  expect(row[row.length - 1]).toBe("no");
  const nums = row.filter((_, i) => i !== 1 && i !== row.length - 1).map(Number);
  const expected = [T_NINETY, 1, 2, -1.5, S3 / 2, 0, 0.5, S3 / 2, 1.5, -S3 / 2, 2, 0];
  expect(nums).toHaveLength(expected.length);
  expected.forEach((v, i) => expect(Math.abs(nums[i]! - v), `column ${i}`).toBeLessThan(1e-9));

  const samplesDownload = page.waitForEvent("download");
  await results(page)
    .getByRole("button", { name: /^Download centres and velocities/ })
    .click();
  const samplesCsv = await samplesDownload;
  expect(samplesCsv.suggestedFilename()).toMatch(
    /^physics\.collisions\.discs_[0-9a-f]{8}_samples\.csv$/,
  );
  const sm = (await readFile((await samplesCsv.path())!, "utf8")).trim().split(/\r?\n/);
  // The even grid of 401 samples on [0, 2.5], joined with the collision time (not on the grid,
  // since 1.0669873 / 0.00625 is not a whole number): 401 or 402 data rows.
  expect(sm.length - 1).toBeGreaterThanOrEqual(401);
  expect(sm.length - 1).toBeLessThanOrEqual(402);
  // t, x1, y1, x2, y2, vx1, vy1, vx2, vy2.
  expect(sm[0]!.split(",")).toHaveLength(9);
  expect(sm[0]).toContain("[m]");
  expect(sm[0]).toContain("[m/s]");
  const first = sm[1]!.split(",").map(Number);
  [0, 1, 2.5, 4, 2, 2, 0, 0, 0].forEach((v, i) =>
    expect(Math.abs(first[i]! - v)).toBeLessThan(1e-12),
  );
  // At T = 2.5, after the collision at t1: x1 = 1 + 2 t1 + 1/2 (T - t1), x2 = 4 + 3/2 (T - t1),
  // y1 = 5/2 + (sqrt(3)/2)(T - t1), y2 = 2 - (sqrt(3)/2)(T - t1), v' as above.
  const tail = 2.5 - T_NINETY;
  const last = sm[sm.length - 1]!.split(",").map(Number);
  const end = [
    2.5,
    1 + 2 * T_NINETY + 0.5 * tail,
    2.5 + (S3 / 2) * tail,
    4 + 1.5 * tail,
    2 - (S3 / 2) * tail,
    0.5,
    S3 / 2,
    1.5,
    -S3 / 2,
  ];
  end.forEach((v, i) => expect(Math.abs(last[i]! - v), `column ${i}`).toBeLessThan(1e-9));
});

test("discs: a saved run reopens from the experiment log on the discs page with its inputs", async ({
  page,
}) => {
  await openDiscs(page);
  await page.getByRole("button", { name: "ninety degrees", exact: true }).click();
  // Values no other test uses: disc 1 (1.5, 2.1) r 0.6 and disc 2 (4.4, 2.5) r 0.5 are 2.93 m
  // apart (> 1.1), and inside the 9.1 x 6.3 box.
  const inputs: Record<string, string> = {
    "#field-d1-mass": "1.3",
    "#field-d1-radius": "0.6",
    "#field-d1-x0": "1.5",
    "#field-d1-y0": "2.1",
    "#field-d1-vx0": "2.3",
    "#field-d1-vy0": "0.4",
    "#field-d2-mass": "2.1",
    "#field-d2-x0": "4.4",
    "#field-d2-y0": "2.5",
    "#field-d2-vx0": "-0.7",
    "#field-d2-vy0": "0.2",
    "#field-d-box_width": "9.1",
    "#field-d-box_height": "6.3",
    "#field-d-restitution": "0.64",
    "#field-d-wall_restitution": "0.87",
    "#field-d-duration": "3.5",
    "#field-d-n_samples": "53",
  };
  for (const [sel, value] of Object.entries(inputs)) await page.locator(sel).fill(value);
  await page.getByRole("button", { name: "Run simulation" }).click();
  const runId = await shownRunId(page);

  await page.getByRole("link", { name: "Experiments" }).click();
  await page.getByRole("button", { name: "Physics" }).click();
  const row = logRow(page, runId);
  await expect(row).toContainText("Discs in a box");
  await row.getByRole("link", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`/physics/collisions/discs\\?run=${runId}`));
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  await expect(page.getByRole("group", { name: "Block 1" })).toHaveCount(0);
  for (const [sel, value] of Object.entries(inputs)) {
    await expect(page.locator(sel)).toHaveValue(value);
  }
  // The untouched fields come back too (preset values: disc 2's radius is 0.5, e_w and the cap).
  await expect(page.locator("#field-d2-radius")).toHaveValue("0.5");
  await expect(page.locator("#field-d-max_events")).toHaveValue("1000");
  // Its result is back too, with nothing pressed.
  expect(await shownRunId(page)).toBe(runId);
  await expect(results(page).getByText("Collisions (all kinds)")).toBeVisible();
});

test("a saved blocks run reopens on the blocks page", async ({ page }) => {
  await page.goto("/physics/collisions");
  await page.getByRole("button", { name: "equal masses", exact: true }).click();
  await page.locator("#field-b1-mass").fill("1.9");
  await page.getByRole("button", { name: "Run simulation" }).click();
  const runId = await shownRunId(page);
  await page.goto(`/physics/collisions?run=${runId}`);
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  await expect(page.locator("#field-b1-mass")).toHaveValue("1.9");
  await expect(page.getByRole("group", { name: "Disc 1" })).toHaveCount(0);
});

test("discs: a refused request shows the server's reason (overlapping discs)", async ({ page }) => {
  await openDiscs(page);
  // Disc 2 starts 0.5 m from disc 1's centre, inside the radii sum of 1 m: the validator refuses.
  await page.locator("#field-d2-x0").fill("1.5");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /must start apart/ })).toBeVisible();
});

test("jammed discs come to rest at the wall, or collide on with the rule off", async ({ page }) => {
  await page.goto("/physics/collisions/discs");
  await page.getByRole("button", { name: "Wall jam" }).click();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByText(/A simple rule, not the collisions themselves/)).toBeVisible();
  const table = page.getByRole("table", { name: "Collisions" });
  await expect(table.getByRole("cell", { name: /^jam at a wall/ })).toHaveCount(1);
  await expect(page.getByTestId("collapse-label")).toHaveCount(0);

  await page.getByLabel("Jammed discs come to rest").uncheck();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByTestId("collapse-label")).toBeVisible();
  await expect(table.getByRole("cell", { name: /^jam at a wall/ })).toHaveCount(0);
});
