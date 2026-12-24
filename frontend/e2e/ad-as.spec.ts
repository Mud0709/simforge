import { readFile } from "node:fs/promises";

import { type Page, expect, test } from "@playwright/test";

import { drawsGraphs, navLink, showGraph, shownRunId } from "./helpers";

// Roadmap 3.2, slice 4, end to end: browser -> Next.js -> FastAPI -> NumPy -> SQLite
// (docs/plans/ROADMAP_3_2_PLAN.md, D1-D11). The page is /economy/ad-as, reached from the nav
// link "AD-AS", with the heading "AD-AS model"; the chart titles, test ids and labels are
// those fixed in src/components/AdAsLab.test.tsx. The expected numbers are closed forms written
// here from the plan's model, not read from the backend:
//   AD  x_t = d_t + eta (m_t - p_t),  SRAS  p_t = p_{t-1} + kappa x_t + s_t,
//   phi = 1/(1 + eta kappa), half-life = ln 2 / ln(1 + eta kappa).
// Defaults: eta = 1, kappa = 0.5 (phi = 2/3), horizon 40, one permanent +5 monetary shock at
// period 5 (m_t = 5 for t >= 5, d = s = 0, x_t = p_t = 0 before). Then, with n = t - 5,
//   p_t = 5 (1 - phi^(n+1)),  x_t = eta (m - p_t) = 5 phi^(n+1),  dp* = 5.
// Cost-push alone (size a, persistence rho): impact p = phi a, impact x = -eta phi a (the plan's
// R4: prices up, output down), dp* = 0.
const eta = 1;
const kappa = 0.5;
const phi = 1 / (1 + eta * kappa);
// formatSig shows 6 significant figures, so a number read from the page agrees with the exact
// value to a relative 5e-6 (half a unit in the sixth digit, worst case 5e-6 for a leading 1).
const SHOWN = 6e-6;
const close = (shown: string, exact: number) =>
  expect(Math.abs(Number(shown.replace("−", "-")) - exact) / Math.abs(exact)).toBeLessThan(SHOWN);

const region = (page: Page, name: string) => page.getByRole("region", { name });
const text = (page: Page, testId: string) => page.getByTestId(testId).innerText();

type Trace = { name?: string; x?: number[]; y?: number[]; line?: { dash?: string } };
/** The traces handed to a Plotly chart, read from its graph div (as e2e/reference.spec.ts). */
const traces = async (page: Page, title: string) => {
  const chart = await showGraph(page, title);
  // Plotly draws after the result renders: wait until it has attached its traces.
  await expect
    .poll(() => chart.evaluate((el) => Array.isArray((el as unknown as { data?: Trace[] }).data)), {
      message: `${title}: Plotly has attached its traces`,
    })
    .toBe(true);
  return chart.evaluate((el) => (el as unknown as { data: Trace[] }).data.map((t) => ({ ...t })));
};

test("the AD-AS page: default run, x and p against the zero baseline, pi, the plane, summary, equations, checks", async ({
  page,
}) => {
  await page.goto("/");
  await (await navLink(page, "Economics", "AD-AS")).click();
  await expect(page).toHaveURL(/\/economy\/ad-as$/);
  await expect(page.getByRole("heading", { name: "AD-AS model" })).toBeVisible();
  await page.getByRole("button", { name: "Run model" }).click();
  await shownRunId(page);

  // Summary (closed forms).
  await expect(page.getByTestId("summary-convergence")).toBeVisible();
  close(await text(page, "summary-convergence"), phi);
  close(await text(page, "summary-half-life"), Math.log(2) / Math.log(1 + eta * kappa));
  close(await text(page, "summary-long-run"), 5);
  close(await text(page, "summary-impact-gap"), 5 * phi * eta);
  close(await text(page, "summary-impact-price"), 5 * phi * kappa * eta);
  close(await text(page, "summary-final-gap"), 5 * phi ** 36);
  close(await text(page, "summary-final-price"), 5 * (1 - phi ** 36));
  for (const id of ["summary-convergence", "summary-half-life"]) {
    await expect(page.getByTestId(id).locator("..")).toContainText(/mechanism/i);
  }

  // The note comes before the summary, in the Results region.
  const results = region(page, "Results");
  await expect(results.getByTestId("illustrative-note")).toContainText(
    /illustrative model output/i,
  );
  const noteFirst = await results.evaluate((el) => {
    const note = el.querySelector('[data-testid="illustrative-note"]')!;
    const k = el.querySelector('[data-testid="summary-convergence"]')!;
    return !!(note.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(noteFirst).toBe(true);

  // Four charts, drawn by the real Plotly.
  const vis = region(page, "Visualisation");
  await drawsGraphs(vis, 4);

  // x_t: zero baseline; the scenario is 0 before period 5, then 5 phi^(n+1).
  const gap = await traces(page, "Output gap x");
  const gapBase = gap.find((t) => t.name === "Without the shock")!;
  const gapScen = gap.find((t) => t.name === "With the shock")!;
  expect(gapBase.y!.length).toBe(41);
  expect(gapBase.y!.every((v) => v === 0)).toBe(true);
  expect(gapScen.y!.slice(0, 5).every((v) => v === 0)).toBe(true);
  expect(Math.abs(gapScen.y![5]! - 5 * phi)).toBeLessThan(1e-9);
  expect(Math.abs(gapScen.y![6]! - 5 * phi ** 2)).toBeLessThan(1e-9);

  // p_t with the dashed dp* = 5.
  const price = await traces(page, "Price level p");
  const priceScen = price.find((t) => t.name === "With the shock")!;
  expect(price.find((t) => t.name === "Without the shock")!.y!.every((v) => v === 0)).toBe(true);
  expect(priceScen.y!.slice(0, 5).every((v) => v === 0)).toBe(true);
  expect(Math.abs(priceScen.y![5]! - 5 * (1 - phi))).toBeLessThan(1e-9);
  expect(Math.abs(priceScen.y![40]! - 5 * (1 - phi ** 36))).toBeLessThan(1e-9);
  const star = price.find((t) => /Δp\*/.test(t.name ?? ""))!;
  expect(star.line?.dash).toBe("dash");
  for (const v of star.y!) expect(Math.abs(v - 5)).toBeLessThan(1e-9);

  // pi_t = p_t - p_{t-1}: 0 before 5, then 5(1 - phi) at 5 and 5 phi (1 - phi) at 6.
  const infl = (await traces(page, "Inflation π")).find((t) => t.name === "With the shock")!;
  expect(infl.y![4]).toBe(0);
  expect(Math.abs(infl.y![5]! - 5 * (1 - phi))).toBeLessThan(1e-9);
  expect(Math.abs(infl.y![6]! - 5 * phi * (1 - phi))).toBeLessThan(1e-9);

  // The AD-AS plane: LRAS at x = 0, AD and SRAS at periods 4, 5 and 40 (s_min - 1, s_min, H).
  const plane = await traces(page, "AD-AS diagram");
  const lras = plane.find((t) => /^LRAS/.test(t.name ?? ""))!;
  expect(lras.x!.every((v) => v === 0)).toBe(true);
  const names = plane.map((t) => t.name ?? "");
  for (const [n, t] of [
    ["₁", 4],
    ["₂", 5],
    ["₃", 40],
  ]) {
    expect(names).toContain(`AD${n} (period ${t})`);
    expect(names).toContain(`SRAS${n} (period ${t})`);
  }
  // Value of the straight line through a trace's first two points, at x.
  const lineAt = (t: Trace, x: number) =>
    t.y![0]! + ((t.y![1]! - t.y![0]!) / (t.x![1]! - t.x![0]!)) * (x - t.x![0]!);
  // At period 5 the curves cross at the period's equilibrium (x_5, p_5) = (5 phi, 5 (1 - phi)):
  // AD p = 5 - x/eta and SRAS p = p_4 + kappa x = kappa x both give it (the plan's R4).
  const ad5 = plane.find((t) => t.name === "AD₂ (period 5)")!;
  const sras5 = plane.find((t) => t.name === "SRAS₂ (period 5)")!;
  expect(Math.abs(lineAt(ad5, 5 * phi) - 5 * (1 - phi))).toBeLessThan(1e-9);
  expect(Math.abs(lineAt(sras5, 5 * phi) - 5 * (1 - phi))).toBeLessThan(1e-9);
  // Before the shock the curves cross at the origin (x = p = 0): AD p = -x, SRAS p = 0.5 x.
  expect(
    Math.abs(
      lineAt(
        plane.find((t) => t.name === "AD₁ (period 4)")!,
        0,
      ),
    ),
  ).toBeLessThan(1e-9);
  expect(
    Math.abs(
      lineAt(
        plane.find((t) => t.name === "SRAS₁ (period 4)")!,
        0,
      ),
    ),
  ).toBeLessThan(1e-9);
  const path = plane.find((t) => t.name === "Where the economy went")!;
  expect(Math.abs(path.x![5]! - 5 * phi)).toBeLessThan(1e-9);
  expect(Math.abs(path.y![5]! - 5 * (1 - phi))).toBeLessThan(1e-9);

  // The two notes under the editor.
  const parameters = region(page, "Parameters");
  await expect(parameters).toContainText(/demand and fiscal shifts enter identically/i);
  await expect(parameters).toContainText(/cost-push is an inflation shock/i);

  // E1-E7 under Assumptions; the four checks under Validation, none failing.
  const assumptions = region(page, "Assumptions");
  for (const id of ["E1", "E2", "E3", "E4", "E5", "E6", "E7"]) {
    await expect(assumptions.getByTestId(`equation-${id}`)).toBeVisible();
  }
  const validation = region(page, "Validation");
  for (const id of [
    "identical_before_first_effect",
    "ad_residual",
    "sras_residual",
    "distance_to_long_run",
  ]) {
    await expect(validation.getByTestId(`check-${id}`)).toBeVisible();
  }
  await expect(validation.getByTestId("check-identical_before_first_effect")).toContainText("Pass");
  await expect(validation.getByText("Fail", { exact: true })).toHaveCount(0);
});

test("a temporary cost-push shock: prices up, output down, prices return (stagflation)", async ({
  page,
}) => {
  await page.goto("/economy/ad-as");
  const g = page.getByRole("group", { name: "Shock 1" });
  await g.getByLabel("Kind").selectOption("cost_push");
  await g.getByLabel(/^Size/).fill("3");
  await g.getByLabel(/^Persistence/).fill("0.5");
  await page.getByRole("button", { name: "Run model" }).click();
  await shownRunId(page);
  // Impact: p = phi a = 2, x = -eta phi a = -2; dp* = 0 because the shock is temporary.
  await expect(page.getByTestId("summary-convergence")).toBeVisible();
  close(await text(page, "summary-impact-price"), phi * 3);
  close(await text(page, "summary-impact-gap"), -eta * phi * 3);
  await expect(page.getByTestId("summary-long-run")).toHaveText("0");
  await expect(region(page, "Results")).toContainText(/all shocks temporary/i);
  // Wait for Plotly's first draw before reading trace data (as the first test does).
  await expect(region(page, "Visualisation").locator(".chart .main-svg").first()).toBeVisible();
  const price = await traces(page, "Price level p");
  const star = price.find((t) => /Δp\*/.test(t.name ?? ""))!;
  expect(star.y!.every((v) => v === 0)).toBe(true);
});

test("the shock editor offers four kinds, takes four shocks, refuses a fifth and a size of 101", async ({
  page,
}) => {
  await page.goto("/economy/ad-as");
  const options = page.getByRole("group", { name: "Shock 1" }).getByLabel("Kind").locator("option");
  await expect(options).toHaveCount(4);
  expect(await options.evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))).toEqual([
    "demand",
    "fiscal",
    "monetary",
    "cost_push",
  ]);
  const groups = page.getByRole("group", { name: /^Shock \d+$/ });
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

  const size = page.getByRole("group", { name: "Shock 1" }).getByLabel(/^Size/);
  await size.fill("101");
  await page.getByRole("button", { name: "Run model" }).click();
  await expect(size).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("status").filter({ hasText: "Showing run" })).toHaveCount(0);
});

test("switching a permanent shock to cost-push runs, and says what changed", async ({ page }) => {
  await page.goto("/economy/ad-as");
  const shock = page.getByRole("group", { name: "Shock 1" });
  await shock.getByLabel("Kind").selectOption("cost_push");
  await expect(shock.getByLabel(/^Persistence/).first()).toHaveValue("0.5");
  await page.getByRole("button", { name: "Run model" }).click();
  await expect(page.getByTestId("change-sentence")).toContainText(
    "You changed the shock: its kind to cost-push and its persistence to 0.5.",
  );
  // The model has no permanent cost-push shock (plan D4): the field says so.
  await shock
    .getByLabel(/^Persistence/)
    .first()
    .fill("1");
  await page.getByRole("button", { name: "Run model" }).click();
  await expect(shock.getByText("Must be ≤ 0.9")).toBeVisible();
});

// Save -> reopen from ?run= -> pin as the reference run -> change one input and run again ->
// faded reference curves and the one differing input -> CSV headers -> reload recomputes the
// reference. Input values no other test uses, runs found by id, so parallel tests cannot clash.
test("save, reopen from ?run=, pin as the reference run, and export CSV", async ({ page }) => {
  await page.goto("/economy/ad-as");
  await page.getByLabel(/^AD slope/).fill("1.7");
  await page.getByLabel(/^SRAS slope/).fill("0.31");
  await page.getByLabel(/^Horizon/).fill("33");
  await page.getByRole("button", { name: "Run model" }).click();
  const referenceId = await shownRunId(page);

  // Reopen: the stored inputs fill a fresh page, which shows the saved run again.
  await page.goto(`/economy/ad-as?run=${referenceId}`);
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  await expect(page.getByLabel(/^AD slope/)).toHaveValue("1.7");
  await expect(page.getByLabel(/^SRAS slope/)).toHaveValue("0.31");
  await expect(page.getByLabel(/^Horizon/)).toHaveValue("33");
  await expect(page.getByRole("group", { name: /^Shock \d+$/ })).toHaveCount(1);
  expect(await shownRunId(page)).toBe(referenceId);

  await page.getByRole("button", { name: "Run model" }).click();
  await expect
    .poll(async () => shownRunId(page), { message: "a new run is shown" })
    .not.toBe(referenceId);
  const reference = page.getByRole("region", { name: "Reference run" });
  await reference.getByRole("button", { name: "Pin as reference run" }).click();
  await expect(page).toHaveURL(new RegExp(`[?&]ref=${await shownRunId(page)}`));
  await expect(reference.getByTestId("reference-provenance")).toContainText(
    "computed in this session",
  );
  const pinnedId = await shownRunId(page);

  await page.getByLabel(/^AD slope/).fill("1.9");
  await page.getByRole("button", { name: "Run model" }).click();
  await expect
    .poll(async () => shownRunId(page), { message: "a second run is shown" })
    .not.toBe(pinnedId);
  const runId = await shownRunId(page);

  // The reference is drawn faded and dashed on the output-gap chart, and one input differs.
  const faded = (await traces(page, "Output gap x"))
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
  await expect(changed.locator("th")).toHaveText("parameters.eta");
  await expect(changed.locator("td")).toHaveText(["1.7", "1.9"]);

  // CSV: `name [unit]` headers with the backend's units (model.py UNITS), made in the browser.
  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download AD-AS paths (CSV)" }).click();
  const csv = await csvDownload;
  expect(csv.suggestedFilename()).toBe(`economy.ad_as_${runId.slice(0, 8)}_paths.csv`);
  const csvText = await readFile((await csv.path())!, "utf8");
  const lp = "log points from the starting steady state (approximately percent for small changes)";
  expect(csvText.split(/\r?\n/)[0]).toBe(
    "period [period]," +
      `output_gap [${lp}],` +
      `price [${lp}],` +
      "inflation [log points per period (approximately percent per period for small changes)]," +
      `ad_position [${lp}],` +
      `sras_position [${lp}]`,
  );
  // One header line and one data row per period 0..33 (horizon 33).
  expect(csvText.trim().split(/\r?\n/).length).toBe(1 + 34);

  // A reload keeps ?ref= and recomputes the reference from the experiment log.
  await page.reload();
  await expect(reference.getByTestId("reference-provenance")).toHaveText(
    "recomputed, bit-identical",
  );
});
