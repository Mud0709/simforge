import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { drawsGraphs, holdStill, logRow, showGraph, shownRunId } from "./helpers";

// Full stack for two-body orbits (roadmap 4.3): browser -> Next.js -> FastAPI -> Kepler's
// equation -> SQLite. Expected values are closed forms worked here by hand, never read back from
// the page.
//
// EARTH_SUN (preset): a = 1.000001 au around GM_sun = 1.3271244e20 m^3/s^2, so by Kepler's third
// law T = 2 pi sqrt(a^3 / mu) = 2 pi sqrt(3.3479e33 / 1.3271e20) = 3.1558e7 s = 365.25 days, and
// e = 0.0167 (a nearly circular orbit).
//
// HALLEY (preset): a = 17.83 au, e = 0.967. In years and au, T = a^1.5 = 17.83^1.5 = 75.29 years
// (= 27 499 days); periapsis a(1 - e) = 0.5884 au and apoapsis a(1 + e) = 35.07 au, so the ratio
// apoapsis / periapsis = (1 + e) / (1 - e) = 1.967 / 0.033 = 59.61.
//
// EQUAL_BINARY (preset): two bodies of one solar mass, a = 1 au, e = 0.5, starting at periapsis,
// where the separation is a(1 - e) = 0.5 au. With equal masses each body is half the separation
// from the barycentre, on opposite sides: body 2 at +0.25 au, body 1 at -0.25 au at t = 0.

const AU = 149_597_870_700; // m, exact (IAU 2012)

const region = (page: Page, name: string) => page.getByRole("region", { name });
const results = (page: Page) => region(page, "Results");

async function runPreset(page: Page, name: string) {
  await page.goto("/physics/orbits");
  await page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "Run simulation" }).click();
  return shownRunId(page);
}

/** The text of the Results row whose first cell starts with `label`. */
async function rowText(page: Page, label: RegExp): Promise<string> {
  return (await results(page).getByRole("row", { name: label }).first().textContent())!;
}

/** Every number in a text, in order (the label's own digits are not matched: callers slice). */
const allNumbers = (text: string): number[] =>
  (text.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) ?? []).map(Number);

test("earth_sun: a, e and a period of 365.25 days (0.1 %), an almost circular orbit", async ({
  page,
}) => {
  await runPreset(page, "Earth and Sun");

  const a = allNumbers((await rowText(page, /^Semi-major axis/)).replace("Semi-major axis a", ""));
  expect(Math.abs(a[0]! / (1.000001 * AU) - 1)).toBeLessThan(1e-6);
  const e = allNumbers((await rowText(page, /^Eccentricity/)).replace("Eccentricity e", ""));
  expect(Math.abs(e[0]! - 0.0167)).toBeLessThan(1e-6);

  const period = (await rowText(page, /^Period T/)).match(/= ([\d.e-]+) days/)![1]!;
  expect(Math.abs(Number(period) / 365.25 - 1)).toBeLessThan(1e-3);

  const vis = region(page, "Visualisation");
  await drawsGraphs(vis, 4);
  await showGraph(vis, /^Areal velocity against time/);
});

test("the third-law row shows both periods with the 'exact by construction' label", async ({
  page,
}) => {
  await runPreset(page, "Earth and Sun");
  const row = results(page).getByRole("row", { name: /^Kepler's third law/ });
  await expect(row).toContainText("exact by construction; the independent check is in the tests");
  const [t, law] = allNumbers((await row.locator("td").first().textContent())!);
  expect(Math.abs(t! / law! - 1)).toBeLessThan(1e-9);
});

test("halley: a long ellipse, T = a^1.5 years and apoapsis / periapsis = (1 + e) / (1 - e)", async ({
  page,
}) => {
  await runPreset(page, "Halley's comet");

  const days = Number((await rowText(page, /^Period T/)).match(/= ([\d.e-]+) days/)![1]);
  // 27 499 days (the page's masses include the comet's, a 1e-9 effect): 0.5 % covers au rounding.
  expect(Math.abs(days / (17.83 ** 1.5 * 365.25) - 1)).toBeLessThan(5e-3);

  const peri = allNumbers(
    (await rowText(page, /^Periapsis a\(/)).replace(/^Periapsis a\(1 − e\)/, ""),
  );
  const apo = allNumbers(
    (await rowText(page, /^Apoapsis a\(/)).replace(/^Apoapsis a\(1 \+ e\)/, ""),
  );
  expect(Math.abs(apo[0]! / peri[0]! / ((1 + 0.967) / (1 - 0.967)) - 1)).toBeLessThan(1e-4);
  expect(Math.abs(peri[0]! / AU - 17.83 * (1 - 0.967))).toBeLessThan(1e-3);

  await expect(region(page, "Animation").getByTestId("scene")).toBeVisible();
});

test("equal_binary: the animation draws two bodies on opposite sides of a fixed barycentre", async ({
  page,
}) => {
  await runPreset(page, "equal binary");
  const scene = region(page, "Animation");
  await expect(scene.getByTestId("body-1")).toBeVisible();
  await expect(scene.getByTestId("body-2")).toBeVisible();
  await expect(scene.getByTestId("barycentre")).toBeVisible();
  const xy = async (n: number) => {
    const b = scene.getByTestId(`body-${n}`);
    return [Number(await b.getAttribute("data-x")), Number(await b.getAttribute("data-y"))];
  };
  await holdStill(page);
  const slider = scene.getByRole("slider", { name: "Time" });
  await slider.press("Home");
  // At t = 0 (periapsis): body 2 at +0.25 au and body 1 at -0.25 au on the x axis.
  const [x2, y2] = await xy(2);
  const [x1, y1] = await xy(1);
  expect(Math.abs(x2! / (0.25 * AU) - 1)).toBeLessThan(1e-9);
  expect(Math.abs(x1! / (-0.25 * AU) - 1)).toBeLessThan(1e-9);
  expect(Math.abs(y1!)).toBeLessThan(1e-3 * AU);
  expect(Math.abs(y2!)).toBeLessThan(1e-3 * AU);
  // At the last sample (two periods, back at periapsis) and mid-run they stay opposite.
  for (const key of ["End", "Home"]) {
    await slider.press(key);
    const [ax, ay] = await xy(1);
    const [bx, by] = await xy(2);
    expect(Math.abs(ax! + bx!)).toBeLessThan(1e-9 * AU);
    expect(Math.abs(ay! + by!)).toBeLessThan(1e-9 * AU);
  }
  await slider.press("End");
  await expect(scene.getByTestId("scene-caption")).toContainText("sample 401 of 401");
});

test("few samples per period: the page says so and the animation says it skips", async ({
  page,
}) => {
  await page.goto("/physics/orbits");
  await page.getByRole("button", { name: "Earth and Sun", exact: true }).click();
  await page.locator("#field-n_samples").fill("20"); // 19 intervals in one period: below 50
  await page.getByRole("button", { name: "Run simulation" }).click();
  await shownRunId(page);
  await expect(
    results(page)
      .getByTestId("run-note")
      .filter({ hasText: /samples per period/ }),
  ).toBeVisible();
  await expect(region(page, "Animation").getByTestId("scene-caption")).toContainText(
    "skip through the orbit",
  );
});

test("the CSV holds the samples: energy adds up and the areal velocity is flat", async ({
  page,
}) => {
  await runPreset(page, "Earth and Sun");
  const download = page.waitForEvent("download");
  await results(page)
    .getByRole("button", { name: /^Download orbit samples/ })
    .click();
  const csv = await download;
  expect(csv.suggestedFilename()).toMatch(/^physics\.orbits\.two_body_[0-9a-f]{8}_samples\.csv$/);
  const lines = (await readFile((await csv.path())!, "utf8")).trim().split(/\r?\n/);
  expect(lines).toHaveLength(402); // the header and the default 401 samples
  const header = lines[0]!.split(",");
  expect(header).toHaveLength(14);
  for (const unit of ["[s]", "[m]", "[m/s]", "[J]", "[m²/s]"]) expect(lines[0]).toContain(unit);
  const rows = lines.slice(1).map((l) => l.split(",").map(Number));
  const col = (prefix: string) => header.findIndex((h) => h.startsWith(prefix));
  const t = col("t ["),
    xRel = col("x_rel"),
    k = col("kinetic"),
    p = col("potential");
  const tot = col("total_energy"),
    areal = col("areal_velocity");
  // t = 0 at the preset's periapsis (x0 = a(1 - e) = 147 099 733 358.9 m, y0 = 0).
  expect(rows[0]![t]).toBe(0);
  expect(Math.abs(rows[0]![xRel]! / 147099733358.89624 - 1)).toBeLessThan(1e-12);
  // One period ends the run: T = 3.1558196e7 s, the preset's duration.
  expect(Math.abs(rows[400]![t]! / 31558195.965114955 - 1)).toBeLessThan(1e-12);
  const a0 = rows[0]![areal]!;
  for (const r of rows) {
    // total = kinetic + potential (stored as separate columns: rounding of one addition).
    expect(Math.abs(r[k]! + r[p]! - r[tot]!)).toBeLessThan(1e-12 * Math.abs(r[p]!));
    // Kepler's second law: dA/dt is constant (rounding only: 1e-9 relative is far above it).
    expect(Math.abs(r[areal]! / a0 - 1)).toBeLessThan(1e-9);
  }
});

test("a saved run reopens from the experiment log with its inputs and its result", async ({
  page,
}) => {
  await page.goto("/physics/orbits");
  // [selector, typed, shown after reopening]. Values no other test uses, a bound orbit:
  // mu = G (7.1e24 + 3.3e22) = 4.76e14, r0 = 3.86e8 m, v0^2 = 8.07e5 gives energy about -8.3e5 J/kg.
  // The boxes open in units that suit the Earth's orbit.
  for (const [label, unit] of [
    ["Mass m₁", "kg"],
    ["Mass m₂", "kg"],
    ["Relative position x₀", "km"],
    ["Relative position y₀", "km"],
  ] as const)
    await page.getByLabel(`Unit: ${label}`).selectOption(unit);
  // Reopened, each shows the unit it reads best in: 7.1e24 kg is 1.18884 × 5.9722e24 kg.
  const inputs: [string, string, string][] = [
    ["#field-m1", "7.1e24", "1.18884"],
    ["#field-m2", "3.3e22", "3.3e22"],
    ["#field-x0", "3.7e5", "370000"],
    ["#field-y0", "1.1e5", "110000"],
    ["#field-vx0", "-0.18", "-0.18"],
    ["#field-vy0", "0.88", "0.88"],
    ["#field-duration", "30", "30"],
    ["#field-n_samples", "83", "83"],
  ];
  for (const [sel, typed] of inputs) await page.locator(sel).fill(typed);
  await page.getByRole("button", { name: "Run simulation" }).click();
  const runId = await shownRunId(page);

  await page.getByRole("link", { name: "Experiments" }).click();
  await page.getByRole("button", { name: "Physics" }).click();
  const row = logRow(page, runId);
  await expect(row).toContainText("Orbits");
  await row.getByRole("link", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`/physics/orbits\\?run=${runId}`));
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  for (const [sel, , shown] of inputs) await expect(page.locator(sel)).toHaveValue(shown);
  // Its result is back too, with nothing pressed.
  expect(await shownRunId(page)).toBe(runId);
  await expect(results(page).getByText("Semi-major axis a")).toBeVisible();
});
