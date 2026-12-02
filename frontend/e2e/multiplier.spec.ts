import { readFile } from "node:fs/promises";

import { type Page, expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Roadmap 3.1, slice 4, end to end: browser -> Next.js -> FastAPI -> NumPy -> SQLite. The
// expected numbers are closed forms written here from the plan's D1 (Y_t = A + bY_{t-1},
// b = c(1 - tau) - m, w = 1 - b, k = 1/w, tax multiplier -c/w), not read from the backend.
// Defaults: c = 0.8, tau = 0.2, m = 0.1 (b = 0.54, w = 0.46), A = 50 + 150 + 200 + 0 = 400,
// horizon 40, one permanent +10 government-spending shock from period 5.
const b = 0.8 * 0.8 - 0.1;
const w = 1 - b;
// formatSig shows 6 significant figures, so a number read from the page agrees with the exact
// value to a relative 5e-6 (half a unit in the sixth digit, worst case 5e-6 for a leading 1).
const SHOWN = 6e-6;
const close = (shown: string, exact: number) =>
  expect(Math.abs(Number(shown.replace("−", "-")) - exact) / Math.abs(exact)).toBeLessThan(SHOWN);

const region = (page: Page, name: string) => page.getByRole("region", { name });
const text = (page: Page, testId: string) => page.getByTestId(testId).innerText();

type Trace = { name?: string; type?: string; x?: number[]; y?: number[]; line?: { dash?: string } };
/** The traces handed to a Plotly chart, read from its graph div (as e2e/reference.spec.ts).
 * After a rerun the chart is drawn again, and Plotly attaches `data` to the new div only once it
 * has plotted, so wait for it before reading. */
const traces = async (page: Page, title: string) => {
  const chart = page.getByRole("img", { name: title });
  await expect
    .poll(() => chart.evaluate((el) => Array.isArray((el as unknown as { data?: Trace[] }).data)), {
      message: `${title}: Plotly has attached its traces`,
    })
    .toBe(true);
  return chart.evaluate((el) => (el as unknown as { data: Trace[] }).data.map((t) => ({ ...t })));
};

test("the multiplier page: default run, both Y paths, dY and dY*, rounds, budget, equations, checks", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Multiplier", exact: true })
    .click();
  await expect(page).toHaveURL(/\/economy\/multiplier$/);
  await expect(page.getByRole("heading", { name: "Multiplier model" })).toBeVisible();
  await page.getByRole("button", { name: "Run model" }).click();
  await shownRunId(page);

  // Summary (closed forms): k = 1/w, tax multiplier -c/w, dY* = 10/w, impact 1, final dY.
  await expect(page.getByTestId("summary-multiplier")).toBeVisible();
  close(await text(page, "summary-multiplier"), 1 / w);
  close(await text(page, "summary-tax-multiplier"), -0.8 / w);
  close(await text(page, "summary-long-run"), 10 / w);
  close(await text(page, "summary-impact"), 1);
  // dY_t = 10 (1 - b^(n+1))/w, n = t - 5; the horizon is t = 40, so n = 35.
  close(await text(page, "summary-final"), (10 * (1 - b ** 36)) / w);
  // Cumulative multiplier: sum of dY over t = 5..40 per 10 x 36 units of extra spending, with
  // sum_{n=0}^{35} (1 - b^(n+1)) = 36 - b (1 - b^36)/w.
  close(await text(page, "summary-cumulative"), ((10 / w) * (36 - (b * (1 - b ** 36)) / w)) / 360);

  // The note comes before the summary, in the Results region.
  const results = region(page, "Results");
  await expect(results.getByTestId("illustrative-note")).toContainText(
    /illustrative model output/i,
  );
  const noteFirst = await results.evaluate((el) => {
    const note = el.querySelector('[data-testid="illustrative-note"]')!;
    const k = el.querySelector('[data-testid="summary-multiplier"]')!;
    return !!(note.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(noteFirst).toBe(true);

  // Four charts, drawn by the real Plotly.
  const vis = region(page, "Visualisation");
  await expect(vis.locator(".chart")).toHaveCount(4);
  await expect(vis.locator(".chart .main-svg").first()).toBeVisible();

  const y = await traces(page, "Output Y: baseline and scenario");
  const base = y.find((t) => t.name === "Baseline")!;
  const scen = y.find((t) => t.name === "Scenario")!;
  expect(base.y!.length).toBe(41);
  // Baseline is the steady state Y* = A/w at every period; before the shock both paths agree.
  for (const v of base.y!) expect(Math.abs(v - 400 / w) / (400 / w)).toBeLessThan(1e-9);
  expect(scen.y!.slice(0, 5)).toEqual(base.y!.slice(0, 5));
  expect(scen.y![40]! - base.y![40]!).toBeGreaterThan(0);

  const d = await traces(page, "Deviation ΔY from baseline");
  const dy = d.find((t) => t.name === "ΔY")!;
  const star = d.find((t) => /ΔY\*/.test(t.name ?? ""))!;
  expect(star.line?.dash).toBe("dash");
  for (const v of star.y!) expect(Math.abs(v - 10 / w) / (10 / w)).toBeLessThan(1e-9);
  // dY_5 = 10 (impact), dY_6 = 10 (1 + b): the recurrence by hand.
  expect(dy.y![4]).toBe(0);
  expect(Math.abs(dy.y![5]! - 10)).toBeLessThan(1e-9);
  expect(Math.abs(dy.y![6]! - 10 * (1 + b))).toBeLessThan(1e-9);

  // Rounds of spending: 10 b^j for j = 0..30 (31 bars), as bars.
  const [bars] = await traces(page, "Rounds of spending");
  expect(bars!.type).toBe("bar");
  expect(bars!.y!.length).toBe(31);
  for (const j of [0, 1, 2, 30]) {
    expect(Math.abs(bars!.y![j]! - 10 * b ** j)).toBeLessThan(1e-9 * 10);
  }

  // Budget balance, baseline: tau Y* + T - G = 0.2 x 400/w - 200.
  const bb = (await traces(page, "Budget balance")).find((t) => t.name === "Baseline")!;
  expect(Math.abs(bb.y![0]! - (0.2 * (400 / w) - 200))).toBeLessThan(1e-9 * 400);

  // E1-E6 under Assumptions; the five checks under Validation, none failing.
  const assumptions = region(page, "Assumptions");
  for (const id of ["E1", "E2", "E3", "E4", "E5", "E6"]) {
    await expect(assumptions.getByTestId(`equation-${id}`)).toBeVisible();
  }
  const validation = region(page, "Validation");
  for (const id of [
    "identical_before_first_effect",
    "steady_state_residual",
    "deviation_consistency",
    "expenditure_identity",
    "distance_to_long_run",
  ]) {
    await expect(validation.getByTestId(`check-${id}`)).toBeVisible();
  }
  await expect(validation.getByTestId("check-identical_before_first_effect")).toContainText("Pass");
  await expect(validation.getByText("Fail", { exact: true })).toHaveCount(0);
});

test("the shock editor takes four shocks and refuses a fifth", async ({ page }) => {
  await page.goto("/economy/multiplier");
  const groups = page.getByRole("group", { name: /^Shock \d+$/ });
  await expect(groups).toHaveCount(1);
  const add = page.getByRole("button", { name: "Add shock" });
  for (let n = 2; n <= 4; n++) {
    await add.click();
    await expect(groups).toHaveCount(n);
  }
  await expect(add).toBeDisabled();
  await expect(page.getByText(/at most 4 shocks/i)).toBeVisible();
  await page.getByRole("button", { name: "Remove shock 4" }).click();
  await expect(groups).toHaveCount(3);
  await expect(add).toBeEnabled();
});

test("the server's 422 explanation appears beside the form", async ({ page }) => {
  await page.goto("/economy/multiplier");
  // All autonomous spending zero: Y* = A/w = 0 is not above 0 (the server's rule, D2).
  for (const label of [
    /^Autonomous consumption/,
    /^Investment/,
    /^Government spending/,
    /^Exports/,
  ]) {
    await page.getByLabel(label).fill("0");
  }
  await page.getByRole("button", { name: "Run model" }).click();
  const alert = region(page, "Parameters").getByRole("alert");
  await expect(alert).toContainText("baseline output Y*");
  await expect(alert).toContainText("must be above 0");
});

// Save -> reopen from ?run= -> pin as the reference run -> change one input and run again ->
// faded reference curves and the one differing input -> CSV headers -> reload recomputes the
// reference. Input values no other test uses, runs found by id, so parallel tests cannot clash.
test("save, reopen from ?run=, pin as the reference run, and export CSV", async ({ page }) => {
  await page.goto("/economy/multiplier");
  await page.getByLabel(/^MPC c/).fill("0.71");
  await page.getByLabel(/^Horizon/).fill("33");
  await page.getByRole("button", { name: "Run model" }).click();
  const referenceId = await shownRunId(page);

  // Reopen: the stored inputs fill a fresh page, and nothing runs until Run is pressed.
  await page.goto(`/economy/multiplier?run=${referenceId}`);
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  await expect(page.getByLabel(/^MPC c/)).toHaveValue("0.71");
  await expect(page.getByLabel(/^Horizon/)).toHaveValue("33");
  await expect(page.getByRole("group", { name: /^Shock \d+$/ })).toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: "Showing run" })).toHaveCount(0);

  await page.getByRole("button", { name: "Run model" }).click();
  await shownRunId(page);
  const reference = page.getByRole("region", { name: "Reference run" });
  await reference.getByRole("button", { name: "Pin as reference run" }).click();
  await expect(page).toHaveURL(new RegExp(`[?&]ref=${await shownRunId(page)}`));
  await expect(reference.getByTestId("reference-provenance")).toContainText(
    "computed in this session",
  );
  const pinnedId = await shownRunId(page);

  await page.getByLabel(/^MPC c/).fill("0.73");
  await page.getByRole("button", { name: "Run model" }).click();
  await expect
    .poll(async () => shownRunId(page), { message: "a second run is shown" })
    .not.toBe(pinnedId);
  const runId = await shownRunId(page);

  // The reference is drawn faded and dashed on the Y chart, and one input differs.
  const faded = (await traces(page, "Output Y: baseline and scenario"))
    .map((t) => t as Trace & { opacity?: number })
    .filter((t) => t.name === "reference run");
  expect(faded.length).toBeGreaterThanOrEqual(1);
  for (const t of faded) {
    expect(t.opacity).toBeLessThan(1);
    expect(t.line?.dash).toBe("dash");
  }
  const inputs = reference.getByRole("table", { name: /Inputs that differ/ });
  await expect(inputs.locator("tbody tr")).toHaveCount(1);
  const changed = inputs.locator("tbody tr").first();
  await expect(changed.locator("th")).toHaveText("parameters.mpc");
  await expect(changed.locator("td")).toHaveText(["0.71", "0.73"]);

  // CSV: `name [unit]` headers with the backend's units (model.py UNITS), made in the browser.
  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download baseline and scenario paths (CSV)" }).click();
  const csv = await csvDownload;
  expect(csv.suggestedFilename()).toBe(`economy.multiplier_${runId.slice(0, 8)}_paths.csv`);
  const csvText = await readFile((await csv.path())!, "utf8");
  const perPath = (p: string) =>
    [
      `${p}_output [model units per period]`,
      `${p}_consumption [model units per period]`,
      `${p}_investment [model units per period]`,
      `${p}_government_spending [model units per period]`,
      `${p}_net_exports [model units per period]`,
      `${p}_tax_revenue [model units per period]`,
      `${p}_budget_balance [model units per period (positive = surplus)]`,
    ].join(",");
  expect(csvText.split(/\r?\n/)[0]).toBe(
    `period [period],${perPath("baseline")},${perPath("scenario")},` +
      "deviation [model units per period]," +
      "budget_deviation [model units per period (positive = surplus)]",
  );
  // One header line and one data row per period 0..33 (horizon 33).
  expect(csvText.trim().split(/\r?\n/).length).toBe(1 + 34);

  // A reload keeps ?ref= and recomputes the reference from the experiment log.
  await page.reload();
  await expect(reference.getByTestId("reference-provenance")).toHaveText(
    "recomputed, bit-identical",
  );
});
