import { readFile } from "node:fs/promises";

import { type Page, expect, test } from "@playwright/test";

import { drawsGraphs, navLink, runSaved, showGraph, shownRunId, unfold } from "./helpers";

// Roadmap 3.3, slice 4, end to end: browser -> Next.js -> FastAPI -> NumPy -> SQLite
// (docs/plans/ROADMAP_3_3_PLAN.md, D1-D11). The page is /economy/nk3, reached from the nav link
// "NK model", with the heading "New Keynesian model"; the chart titles, test ids and labels are
// those fixed in src/components/Nk3Lab.test.tsx. The expected numbers are closed forms written
// here from the plan's model, not read from the backend:
//   IS  x_t = -a r_{t-1} + d_t,  PC  pi_t = pi_{t-1} + kappa x_t + s_t,
//   rule  r_t = phi_pi pi_t + phi_x x_t + m_t,  Okun  u_t = -x_t / beta   (all deviations).
// Defaults: a = 1, kappa = 0.5, phi_pi = 0.5, phi_x = 0.5, beta = 2, horizon 40, one demand shock
// of +1, persistence 0.8, from period 5 (d_t = 0.8^(t-5) for t >= 5). By hand from the equations:
//   x_5 = 1, pi_5 = 0.5, r_5 = 0.5 * 0.5 + 0.5 * 1 = 0.75, u_5 = -0.5;
//   x_6 = -0.75 + 0.8 = 0.05, pi_6 = 0.5 + 0.5 * 0.05 = 0.525, r_6 = 0.2625 + 0.025 = 0.2875.
// The state matrix has trace T = 1 - kappa a phi_pi - a phi_x = 0.25 and determinant
// D = -a phi_x = -0.5, so lambda = (T +- sqrt(T^2 - 4 D)) / 2 = (0.25 +- sqrt(2.0625)) / 2.
const lambda1 = (0.25 + Math.sqrt(2.0625)) / 2;
const lambda2 = (0.25 - Math.sqrt(2.0625)) / 2;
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
  // Plotly attaches `data` to the div once it has drawn; under load that can lag the render.
  await expect
    .poll(() => chart.evaluate((el) => Array.isArray((el as unknown as { data?: Trace[] }).data)))
    .toBe(true);
  return chart.evaluate((el) => (el as unknown as { data: Trace[] }).data.map((t) => ({ ...t })));
};

const run = async (page: Page) => {
  await page.getByRole("button", { name: "Run model" }).click();
  await shownRunId(page);
  // Wait for Plotly's first draw before reading trace data.
  await expect(region(page, "Visualisation").locator(".chart .main-svg").first()).toBeVisible();
};

test("the NK page: default run, four gaps against the zero line, triangle, summary, equations, checks", async ({
  page,
}) => {
  await page.goto("/");
  await (await navLink(page, "Economics", "NK model")).click();
  await expect(page).toHaveURL(/\/economy\/nk3$/);
  await expect(page.getByRole("heading", { name: "New Keynesian model" })).toBeVisible();
  await run(page);

  // Summary: the eigenvalues and the margin are closed forms of the parameters.
  close(await text(page, "summary-eigenvalue-1"), lambda1);
  close(await text(page, "summary-eigenvalue-2"), lambda2);
  close(await text(page, "summary-spectral-radius"), lambda1);
  close(await text(page, "summary-stability-margin"), 2 * (1 - 0.5) - 0.25);
  await expect(page.getByTestId("summary-alternating")).toContainText(/yes/i);
  for (const id of ["summary-eigenvalue-1", "summary-eigenvalue-2", "summary-spectral-radius"]) {
    await expect(page.getByTestId(id).locator("..")).toContainText(/mechanism/i);
  }
  // The shock is temporary (rho = 0.8): both steady-state gaps are 0 and the page says so.
  await expect(page.getByTestId("summary-steady-inflation")).toHaveText("0");
  await expect(page.getByTestId("summary-steady-rate")).toHaveText("0");
  const results = region(page, "Results");
  await expect(results).toContainText(/all shocks temporary/i);

  // The note comes before the summary, in the Results region.
  await expect(results.getByTestId("illustrative-note")).toContainText(
    /illustrative model output/i,
  );
  const noteFirst = await results.evaluate((el) => {
    const note = el.querySelector('[data-testid="illustrative-note"]')!;
    const k = el.querySelector('[data-testid="summary-eigenvalue-1"]')!;
    return !!(note.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(noteFirst).toBe(true);

  // Five charts (four series and the triangle), drawn by the real Plotly.
  const vis = region(page, "Visualisation");
  await drawsGraphs(vis, 5);

  // Every series chart has the zero line "Without the shock", 41 periods of exact zeros.
  const series: [string, string, [number, number][]][] = [
    // [title, scenario trace, [period, exact value] pairs worked out above]
    [
      "Output gap x",
      "With the shock",
      [
        [5, 1],
        [6, 0.05],
      ],
    ],
    [
      "Inflation gap π̃",
      "With the shock",
      [
        [5, 0.5],
        [6, 0.525],
      ],
    ],
    [
      "Real-rate gap r̃",
      "With the shock",
      [
        [5, 0.75],
        [6, 0.2875],
      ],
    ],
    [
      "Unemployment gap ũ",
      "With the shock",
      [
        [5, -0.5],
        [6, -0.025],
      ],
    ],
  ];
  for (const [title, name, points] of series) {
    const t = await traces(page, title);
    const base = t.find((s) => s.name === "Without the shock")!;
    expect(base.y!.length).toBe(41);
    expect(base.y!.every((v) => v === 0)).toBe(true);
    const scen = t.find((s) => s.name === name)!;
    expect(scen.y!.slice(0, 5).every((v) => v === 0)).toBe(true);
    // The values at periods 5 and 6 come from hand arithmetic (above); 1e-9 is far above the
    // float rounding of a handful of operations on numbers of size 1.
    for (const [period, exact] of points) {
      expect(Math.abs(scen.y![period]! - exact)).toBeLessThan(1e-9);
    }
  }
  // The dashed steady-state lines are drawn even when they are 0.
  const pi = (await traces(page, "Inflation gap π̃")).find((t) => /π̃\*/.test(t.name ?? ""))!;
  expect(pi.line?.dash).toBe("dash");
  expect(pi.y!.every((v) => v === 0)).toBe(true);
  const r = (await traces(page, "Real-rate gap r̃")).find((t) => /r̃\*/.test(t.name ?? ""))!;
  expect(r.line?.dash).toBe("dash");

  // The stability triangle: the current point (a phi_x, kappa a phi_pi) = (0.5, 0.25) lies
  // inside the triangle with corners (0,0), (1,0), (0,2): 0.25 < 2 (1 - 0.5) = 1.
  const tri = await traces(page, "Stability triangle");
  const now = tri.find((t) => t.name === "Your settings")!;
  expect(now.x).toEqual([0.5]);
  expect(now.y).toEqual([0.25]);
  const region_ = tri.find((t) => t.name === "Stable region")!;
  const corners = new Set(region_.x!.map((x, i) => `${x},${region_.y![i]}`));
  expect([...corners].sort()).toEqual(["0,0", "0,2", "1,0"]);

  // The two notes and the stability hint under the editor.
  const parameters = region(page, "Parameters");
  await unfold(parameters, "All settings");
  await expect(parameters).toContainText(/demand and fiscal shifts enter identically/i);
  await expect(parameters).toContainText(/cost-push is an inflation shock/i);
  await expect(parameters.getByTestId("stability-lhs")).toHaveText("0.25");
  await expect(parameters.getByTestId("stability-rhs")).toHaveText("1");
  await expect(parameters.getByTestId("stability-hint")).toContainText(/inside the stable region/i);

  // E1-E8 under Assumptions; the four checks under Validation, none failing.
  const assumptions = region(page, "Assumptions");
  for (const id of ["E1", "E2", "E3", "E4", "E5", "E6", "E7", "E8"]) {
    await expect(assumptions.getByTestId(`equation-${id}`)).toBeVisible();
  }
  const validation = region(page, "Validation");
  for (const id of [
    "identical_before_first_effect",
    "is_residual",
    "pc_residual",
    "steady_state",
  ]) {
    await expect(validation.getByTestId(`check-${id}`)).toBeVisible();
  }
  await expect(validation.getByTestId("check-identical_before_first_effect")).toContainText("Pass");
  await expect(validation.getByText("Fail", { exact: true })).toHaveCount(0);
});

// Plan R3 and R4 with phi_x = 0 (so T = q = 1 - kappa a phi_pi): a permanent demand shift D_p
// from period s gives x_{s+n} = D_p q^n and pi_{s+n} = D_p (1 - q^(n+1)) / (a phi_pi), and the
// steady state r* = D_p / a, pi* = D_p / (a phi_pi). Here a = 1.25, phi_pi = 0.4, kappa = 0.5,
// D_p = 3: q = 1 - 0.5 * 1.25 * 0.4 = 0.75, a phi_pi = 0.5, so pi* = 6, r* = 2.4, and with
// s = 5, H = 40 (n = 35 at the horizon): x_H = 3 * 0.75^35, pi_H = 6 (1 - 0.75^36).
// (Check by hand: r_5 = 0.4 * 1.5 = 0.6, x_6 = -1.25 * 0.6 + 3 = 2.25 = 3 * 0.75.)
test("a permanent demand shock: pi* = d/(a phi_pi) and r* = d/a, dashed on the charts", async ({
  page,
}) => {
  await page.goto("/economy/nk3");
  await unfold(region(page, "Parameters"), "All settings");
  await page.getByLabel(/^Rate sensitivity a/).fill("1.25");
  await page.getByLabel(/^Inflation response φ_π/).fill("0.4");
  await page.getByLabel(/^Output response φ_x/).fill("0");
  const g = page.getByRole("group", { name: "Shock 1", exact: true });
  await g.getByLabel(/^Size/).fill("3");
  await g.getByLabel(/^Persistence/).fill("1");
  await run(page);

  const q = 0.75;
  close(await text(page, "summary-steady-inflation"), 6);
  close(await text(page, "summary-steady-rate"), 2.4);
  close(await text(page, "summary-eigenvalue-1"), q);
  await expect(page.getByTestId("summary-eigenvalue-2")).toHaveText("0");
  close(await text(page, "summary-spectral-radius"), q);
  close(await text(page, "summary-stability-margin"), 2 - 0.25);
  await expect(page.getByTestId("summary-alternating")).toContainText(/no/i);
  close(await text(page, "summary-final-output"), 3 * q ** 35);
  close(await text(page, "summary-final-inflation"), 6 * (1 - q ** 36));
  await expect(region(page, "Results")).not.toContainText(/all shocks temporary/i);

  const pi = (await traces(page, "Inflation gap π̃")).find((t) => /π̃\*/.test(t.name ?? ""))!;
  expect(pi.line?.dash).toBe("dash");
  for (const v of pi.y!) expect(Math.abs(v - 6)).toBeLessThan(1e-9);
  const rate = await traces(page, "Real-rate gap r̃");
  const rStar = rate.find((t) => /r̃\*/.test(t.name ?? ""))!;
  expect(rStar.line?.dash).toBe("dash");
  for (const v of rStar.y!) expect(Math.abs(v - 2.4)).toBeLessThan(1e-9);

  // The paths: x_{5+n} = 3 q^n and pi_{5+n} = 6 (1 - q^(n+1)), exactly before period 5 zero.
  const x = (await traces(page, "Output gap x")).find((t) => t.name === "With the shock")!;
  const p = (await traces(page, "Inflation gap π̃")).find((t) => t.name === "With the shock")!;
  expect(x.y!.slice(0, 5).every((v) => v === 0)).toBe(true);
  for (const n of [0, 1, 2, 10, 35]) {
    expect(Math.abs(x.y![5 + n]! - 3 * q ** n)).toBeLessThan(1e-9);
    expect(Math.abs(p.y![5 + n]! - 6 * (1 - q ** (n + 1)))).toBeLessThan(1e-9);
  }
  // The Taylor rule with phi_x = 0 is r = 0.4 pi, and Okun with beta = 2 is u = -x / 2.
  const r = rate.find((t) => t.name === "With the shock")!;
  expect(Math.abs(r.y![10]! - 0.4 * p.y![10]!)).toBeLessThan(1e-9);
  const u = (await traces(page, "Unemployment gap ũ")).find((t) => t.name === "With the shock")!;
  expect(Math.abs(u.y![5]! + 1.5)).toBeLessThan(1e-9);
});

test("phi_pi = 2 with the other defaults: the server's 422 appears beside the form and the old result is marked as old", async ({
  page,
}) => {
  await page.goto("/economy/nk3");
  await unfold(region(page, "Parameters"), "All settings");
  // kappa a phi_pi = 0.5 * 1 * 2 = 1 = 2 (1 - a phi_x) = 1: the boundary, refused (plan D4).
  await page.getByLabel(/^Inflation response φ_π/).fill("2");
  await expect(page.getByTestId("stability-hint")).toContainText(/outside the stable region/i);
  await page.getByRole("button", { name: "Run model" }).click();
  const alert = region(page, "Parameters").getByRole("alert");
  await expect(alert).toContainText("unstable");
  await expect(alert).toContainText("Lower φ_π or φ_x");
  // The page opened on a run of the default settings; it stays, but not as this one's result.
  await expect(
    page.getByText("For the previous settings. Run again to update.").first(),
  ).toBeVisible();
  await expect(page.getByTestId("change-sentence")).toHaveCount(0);
});

test("the editor offers four kinds, refuses a size of 101 and a rate sensitivity of 6", async ({
  page,
}) => {
  await page.goto("/economy/nk3");
  await unfold(region(page, "Parameters"), "All settings");
  const options = page
    .getByRole("group", { name: "Shock 1", exact: true })
    .getByLabel("Kind")
    .locator("option");
  expect(await options.evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))).toEqual([
    "demand",
    "fiscal",
    "monetary",
    "cost_push",
  ]);
  const size = page.getByRole("group", { name: "Shock 1", exact: true }).getByLabel(/^Size/);
  await size.fill("101");
  await page.getByLabel(/^Rate sensitivity a/).fill("6");
  await page.getByRole("button", { name: "Run model" }).click();
  await expect(size).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(/^Rate sensitivity a/)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("status").filter({ hasText: "Showing run" })).toHaveCount(0);
});

// Save -> reopen from ?run= -> pin as the reference run -> change one input and run again ->
// faded reference curves and the one differing input -> CSV headers -> reload recomputes the
// reference. Input values no other test uses, runs found by id, so parallel tests cannot clash.
// kappa a phi_pi = 0.45 * 1.15 * 0.65 = 0.336 and 0.45 * 1.15 * 0.75 = 0.388, both below
// 2 (1 - a phi_x) = 2 (1 - 0.4025) = 1.195, so both runs are accepted.
test("save, reopen from ?run=, pin as the reference run, and export CSV", async ({ page }) => {
  await page.goto("/economy/nk3");
  await unfold(region(page, "Parameters"), "All settings");
  await page.getByLabel(/^Rate sensitivity a/).fill("1.15");
  await page.getByLabel(/^Phillips slope κ/).fill("0.45");
  await page.getByLabel(/^Inflation response φ_π/).fill("0.65");
  await page.getByLabel(/^Output response φ_x/).fill("0.35");
  await page.getByLabel(/^Okun coefficient β/).fill("2.2");
  await page.getByLabel(/^Horizon/).fill("33");
  await page.getByRole("button", { name: "Run model" }).click();
  const referenceId = await shownRunId(page);

  // Reopen: the stored inputs fill a fresh page, which shows the saved run again.
  await page.goto(`/economy/nk3?run=${referenceId}`);
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  await expect(page.getByLabel(/^Rate sensitivity a/)).toHaveValue("1.15");
  await expect(page.getByLabel(/^Phillips slope κ/)).toHaveValue("0.45");
  await expect(page.getByLabel(/^Inflation response φ_π/)).toHaveValue("0.65");
  await expect(page.getByLabel(/^Output response φ_x/)).toHaveValue("0.35");
  await expect(page.getByLabel(/^Okun coefficient β/)).toHaveValue("2.2");
  await expect(page.getByLabel(/^Horizon/)).toHaveValue("33");
  await unfold(region(page, "Parameters"), "All settings");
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

  await page.getByLabel(/^Inflation response φ_π/).fill("0.75");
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
  await expect(changed.locator("th")).toHaveText("parameters.phi_pi");
  await expect(changed.locator("td")).toHaveText(["0.65", "0.75"]);

  // CSV: `name [unit]` headers with the backend's units (nk3/model.py UNITS), made in the browser.
  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download NK paths (CSV)" }).click();
  const csv = await csvDownload;
  expect(csv.suggestedFilename()).toBe(`economy.nk3_${runId.slice(0, 8)}_paths.csv`);
  const csvText = await readFile((await csv.path())!, "utf8");
  expect(csvText.split(/\r?\n/)[0]).toBe(
    "period [period]," +
      "output_gap [log points from potential output (approximately percent)]," +
      "inflation_gap [percentage points per period from the inflation target]," +
      "rate_gap [percentage points per period from the neutral real rate r*]," +
      "unemployment_gap [percentage points from the natural rate of unemployment]",
  );
  // One header line and one data row per period 0..33 (horizon 33).
  expect(csvText.trim().split(/\r?\n/).length).toBe(1 + 34);

  // A reload keeps ?ref= and recomputes the reference from the experiment log.
  await page.reload();
  await expect(reference.getByTestId("reference-provenance")).toHaveText(
    "recomputed, bit-identical",
  );
});

test("one event and one slider are enough: a tougher bank swings output more", async ({ page }) => {
  await page.goto("/economy/nk3");
  await expect(page.getByLabel(/^Phillips slope κ/)).toBeHidden();
  await page.getByLabel("What happens?").selectOption("People spend less");
  await page.getByLabel("How tough is the bank on inflation?").fill("1.9");
  // The page opens on a finished run, so wait for this run's own answer before reading the graph.
  await runSaved(page, page.getByRole("button", { name: "Run model" }));
  // Period 6 by hand: r = 1.9 × (−0.5) + 0.5 × (−1) = −1.45, so x = 1.45 − 0.8 = 0.65.
  // The graph is redrawn a moment after the words change, so ask again until it has the new values.
  await expect(async () => {
    const x = (await traces(page, "Output gap x")).find((t) => t.name === "With the shock")!;
    expect(x.y![5]).toBeCloseTo(-1, 9);
    expect(x.y![6]).toBeCloseTo(0.65, 9);
  }).toPass({ timeout: 10_000 });
  await expect(page.getByText(/The zigzag is a delay/)).toBeVisible();
});
