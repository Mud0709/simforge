import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { logRow, shownRunId } from "./helpers";

// Full stack for the hard-disc gas (roadmap 4.5): browser -> Next.js -> FastAPI -> event-driven
// simulation -> SQLite. Expected values are closed forms worked here by hand, never read back
// from the page.
//
// Packing fraction (plan D5, reachable-area convention): eta' = N pi R^2 / A', with
// A' = (Lx - 2R)(Ly - 2R). For N = 200, R = 1.88e-10 m and a square box of side
// L = 2R + R sqrt(N pi / eta) the packing fraction is eta by construction, so for eta = 0.05
// L = 3.76e-10 + 1.88e-10 sqrt(200 pi / 0.05) = 3.76e-10 + 1.88e-10 * 112.1 = 2.145e-8 m.

const region = (page: Page, name: string) => page.getByRole("region", { name });
const results = (page: Page) => region(page, "Results");

/**
 * The shown run id, waiting for the server's run first. A gas run is seconds of real work by
 * design (the work limit allows about 10 s on the worst request); 200 discs × 10,000 events took
 * over the 5 s default on CI, so the wait is the 30 s the worst request needs with margin.
 */
async function runFinished(page: Page): Promise<string> {
  await expect(page.getByRole("status").filter({ hasText: "Showing run" })).toBeAttached({
    timeout: 30_000,
  });
  return shownRunId(page);
}

type Trace = { name?: string; x?: number[]; y?: number[] };
/** The traces handed to a Plotly chart, read from its graph div (as e2e/ad-as.spec.ts). */
const traces = (page: Page, title: string | RegExp) =>
  page
    .getByRole("img", { name: title })
    .evaluate((el) => (el as unknown as { data: Trace[] }).data.map((t) => ({ ...t })));

async function runPreset(page: Page, name: string, events = "20000") {
  await page.goto("/physics/gas");
  await page.getByRole("button", { name, exact: true }).click();
  // The preset's own cap is 150 000 events (tens of seconds); 20 000 keeps the run short.
  await page.locator("#field-g-max_events").fill(events);
  await page.getByRole("button", { name: "Run simulation" }).click();
  return runFinished(page);
}

test("the default preset: the speed histogram with both laws, Z with its two references", async ({
  page,
}) => {
  await runPreset(page, "argon dilute");
  const vis = region(page, "Visualisation");
  await expect(vis.locator(".chart .main-svg").first()).toBeVisible();
  const hist = await traces(page, /^Speeds of Species 1/);
  const names = hist.map((t) => t.name);
  expect(names).toContain("Exact law for N discs (expected count)");
  expect(names).toContain("2-D Maxwell-Boltzmann (expected count)");
  // Both laws predict counts per bin and add up to the same number of samples, and the
  // measured histogram holds that many too, within a bin's rounding: compare the totals.
  const total = (n: string) => hist.find((t) => t.name?.startsWith(n))!.y!.reduce((a, b) => a + b);
  const measured = total("Measured speeds");
  expect(measured).toBeGreaterThan(100);
  // Both laws are normalised to the same sample count; a bin range that stops short of the
  // tail loses a little probability, so 5 % is generous.
  expect(Math.abs(total("Exact law") / measured - 1)).toBeLessThan(0.05);
  expect(Math.abs(total("2-D Maxwell-Boltzmann") / measured - 1)).toBeLessThan(0.05);

  const z = await traces(page, /^Compressibility factor Z/);
  expect(z.map((t) => t.name)).toEqual(
    expect.arrayContaining([
      "Z in each time block",
      "Virial series (approximate)",
      "Henderson (approximate)",
    ]),
  );
  // At eta' = 0.01 both references are close to the ideal gas value and above it (the discs'
  // own size adds pressure): Z = 1 + 2 eta' (about 1.02) from the second virial coefficient
  // B2 = 2 pi R^2 (per unit area, Z = 1 + 2 eta').
  for (const t of z.filter((t) => /approximate/.test(t.name ?? ""))) {
    expect(Math.abs(t.y![0]! - 1.02)).toBeLessThan(0.02);
  }
  await expect(vis.getByRole("img", { name: /^Temperature of each species/ })).toBeVisible();
});

test("every statistical result carries its label", async ({ page }) => {
  await runPreset(page, "argon dilute");
  const row = (name: RegExp) => results(page).getByRole("row", { name }).first();
  await expect(row(/^Compressibility factor Z/)).toContainText(/time average.*standard error/);
  await expect(row(/^Z, virial/)).toContainText("approximate reference");
  await expect(row(/^Z, Henderson/)).toContainText("approximate reference");
  await expect(row(/^Temperature, Species 1/)).toContainText(/time average/);
  await expect(row(/^Speed test, Species 1/)).toContainText("statistical test");
  await expect(row(/^Speed test, Species 1/)).toContainText("α = 0.001");
  await expect(row(/^Discs N/)).toContainText("exact");
  await expect(results(page).getByRole("table", { name: "Gas results" })).toBeVisible();
});

test("a two-species run tests each species at alpha = 0.0005", async ({ page }) => {
  await runPreset(page, "he ar mixture");
  for (const k of [1, 2]) {
    await expect(
      results(page).getByRole("row", { name: new RegExp(`^Speed test, Species ${k}`) }),
    ).toContainText("α = 0.0005 per species");
  }
  await expect(
    region(page, "Visualisation").getByRole("img", { name: /^Speeds of Species 2/ }),
  ).toBeVisible();
});

test("too few collisions: the page says 'not equilibrated' and draws no histogram", async ({
  page,
}) => {
  // Reachable over HTTP (checked against the real backend): 200 discs at eta' = 0.00101 (just
  // above the 0.001 minimum) in a thin box 6.4971e-6 m wide and 3.7604e-9 m high (just above
  // 20 R = 3.76e-9, so the discs hit the walls far more often than each other) with the minimum
  // 10 000 events give about 1.8 collisions between discs per disc, under the 10 needed.
  // eta' = 200 pi (1.88e-10)^2 / ((6.4971e-6 - 3.76e-10)(3.7604e-9 - 3.76e-10)) = 0.00101.
  await page.goto("/physics/gas");
  await page.locator("#field-s1-count").fill("200");
  await page.locator("#field-g-box_width").fill("6.4971e-6");
  await page.locator("#field-g-box_height").fill("3.7604e-9");
  await page.locator("#field-g-max_events").fill("10000");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await runFinished(page);
  await expect(page.getByTestId("not-equilibrated")).toContainText("Not equilibrated");
  await expect(page.getByTestId("not-equilibrated-summary")).toContainText(
    "neither a pass nor a fail",
  );
  await expect(region(page, "Visualisation").getByRole("img", { name: /^Speeds of/ })).toHaveCount(
    0,
  );
  await expect(results(page).getByRole("row", { name: /^Equilibrated/ })).toContainText("no");
  await expect(results(page).getByRole("row", { name: /^Compressibility factor Z/ })).toContainText(
    "—",
  );
});

test("the animation plays 200 discs and its caption says the frames skip collisions", async ({
  page,
}) => {
  await page.goto("/physics/gas");
  await page.locator("#field-s1-count").fill("200");
  await page.locator("#field-g-box_width").fill("2.145e-8");
  await page.locator("#field-g-box_height").fill("2.145e-8");
  await page.locator("#field-g-max_events").fill("10000");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await runFinished(page);
  const vis = region(page, "Visualisation");
  await expect(vis.getByTestId("gas-disc")).toHaveCount(200);
  await expect(vis.getByTestId("scene-caption")).toContainText(/frames skip collisions/i);
  await expect(vis.getByTestId("scene-caption")).toContainText("200 discs");
  // Play to the last frame at 10x.
  await vis.getByLabel("Playback rate").selectOption("10");
  await vis.getByRole("button", { name: "Play" }).click();
  // The end state, not the transient "Pause" label: a short run can finish playing before a
  // check for "Pause" runs (it did on CI), so wait for the last frame ("frame k of k") instead.
  await expect(vis.getByTestId("scene-caption")).toContainText(/frame (\d+) of \1\b/, {
    timeout: 30_000,
  });
  await expect(vis.getByTestId("gas-disc")).toHaveCount(200);
});

test("a saved run reopens from the experiment log with its inputs", async ({ page }) => {
  await page.goto("/physics/gas");
  await page.getByRole("button", { name: "he ar mixture", exact: true }).click();
  // Values no other test uses. Valid: N = 14 + 6 = 20; R = 1.93e-10, a 4.2e-9 m square box
  // (>= 20 R = 3.86e-9); reachable side 4.2e-9 - 3.86e-10 = 3.814e-9, so
  // eta' = 20 pi (1.93e-10)^2 / (3.814e-9)^2 = 0.161 (inside [0.001, 0.4]); mass ratio
  // 6.5e-26 / 6.7e-27 = 9.7 (at most 100).
  const inputs: Record<string, string> = {
    "#field-s1-count": "14",
    "#field-s1-mass": "6.7e-27",
    "#field-s2-count": "6",
    "#field-s2-mass": "6.5e-26",
    "#field-g-radius": "1.93e-10",
    "#field-g-box_width": "4.2e-9",
    "#field-g-box_height": "4.2e-9",
    "#field-g-temperature": "333",
    "#field-g-seed": "41",
    "#field-g-max_events": "10000",
  };
  for (const [sel, value] of Object.entries(inputs)) await page.locator(sel).fill(value);
  await page.locator("#field-g-start").selectOption("equal_speeds");
  await page.getByRole("button", { name: "Run simulation" }).click();
  const runId = await runFinished(page);

  await page.getByRole("link", { name: "Experiments" }).click();
  await page.getByRole("button", { name: "Physics" }).click();
  const row = logRow(page, runId);
  await expect(row).toContainText("physics.kinetic.gas");
  await row.getByRole("link", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`/physics/gas\\?run=${runId}`));
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  for (const [sel, value] of Object.entries(inputs)) {
    await expect(page.locator(sel)).toHaveValue(value);
  }
  await expect(page.locator("#field-g-start")).toHaveValue("equal_speeds");
  // Nothing runs until the user presses Run.
  await expect(results(page).getByRole("table", { name: "Gas results" })).toHaveCount(0);
});

test("the summary CSV is made in the browser and holds the run's quantities", async ({ page }) => {
  await runPreset(page, "argon dilute", "10000");
  const download = page.waitForEvent("download");
  await results(page)
    .getByRole("button", { name: /^Download run summary/ })
    .click();
  const csv = await download;
  expect(csv.suggestedFilename()).toMatch(/^physics\.kinetic\.gas_[0-9a-f]{8}_summary\.csv$/);
  const lines = (await readFile((await csv.path())!, "utf8")).trim().split(/\r?\n/);
  expect(lines[0]).toBe("quantity,value,unit");
  const byName = Object.fromEntries(lines.slice(1).map((l) => l.split(",")));
  expect(Number(byName.discs)).toBe(40);
  expect(Number(byName.events)).toBe(10000);
  // eta' = 0.01 by construction of the preset (4 significant figures of the box side).
  expect(Math.abs(Number(byName.packing_fraction_eta) - 0.01)).toBeLessThan(1e-4);
  expect(Number(byName.z)).toBeGreaterThan(0.8);
  expect(byName.species1_temperature).not.toBe("");
});

test("a refused request shows the server's reason (a packing fraction above 0.4)", async ({
  page,
}) => {
  await page.goto("/physics/gas");
  // 100 discs in a 3.9e-9 m box (>= 20 R = 3.76e-9, so the box is accepted): the reachable side
  // is 3.9e-9 - 3.76e-10 = 3.524e-9, so eta' = 100 pi (1.88e-10)^2 / (3.524e-9)^2 = 0.894, above
  // the 0.4 maximum: the server refuses and the page shows its message.
  await page.locator("#field-s1-count").fill("100");
  await page.locator("#field-g-box_width").fill("3.9e-9");
  await page.locator("#field-g-box_height").fill("3.9e-9");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /packing fraction/ })).toBeVisible();
});
