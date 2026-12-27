import { readFile } from "node:fs/promises";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { drawsGraphs, runAndWait, showGraph, unfold } from "./helpers";

// Roadmap 3.4, slice 3, end to end: browser -> Next.js -> FastAPI -> NumPy
// (docs/plans/ROADMAP_3_4_PLAN.md, D2-D5). The "Impulse responses" panel sits on /economy/nk3
// (region "Impulse responses"); its labels, chart titles and test ids are those fixed in
// src/components/Nk3ImpulsePanel.test.tsx. The expected numbers are closed forms written here
// from the model, never read from the app:
//   IS  x_t = -a r_{t-1} + d_t,  PC  pi_t = pi_{t-1} + kappa x_t + s_t,
//   rule  r_t = phi_pi pi_t + phi_x x_t + m_t,  Okun  u_t = -x_t / beta   (all deviations).
// Defaults: a = 1, kappa = 0.5, phi_pi = 0.5, phi_x = 0.5, beta = 2, Horizon 40. A unit
// shock starts at lag 0 (plan D3), so before it every gap is 0.
//
// Demand one-off (d_0 = 1, nothing after), by hand from the equations:
//   lag 0: x = 1, pi = kappa = 0.5, r = phi_pi pi + phi_x x = 0.25 + 0.5 = 0.75, u = -1/2;
//   lag 1: x = -a r_0 = -a (phi_pi kappa + phi_x) = -0.75 (and -a phi_pi kappa = -0.25 when
//   phi_x = 0, plan R3).
// Sacrifice ratio (plan D5, proved by telescoping the Phillips curve): SR = 1/kappa = 2 for
// every preset where it is defined and no cost-push term acts after the inflation peak.
const SHOWN = 6e-6; // formatSig shows 6 significant figures: relative error under 5e-6
const close = (shown: string, exact: number) =>
  expect(Math.abs(Number(shown.replace("−", "-")) - exact) / Math.abs(exact)).toBeLessThan(SHOWN);

const panel = (page: Page) => page.getByRole("region", { name: "Impulse responses" });

type Trace = { name?: string; x?: number[]; y?: number[] };
/** The traces handed to a Plotly chart, read from its graph div (as e2e/nk3.spec.ts). */
const traces = async (scope: Locator, title: string) =>
  (await showGraph(scope, title)).evaluate((el) =>
    (el as unknown as { data: Trace[] }).data.map((t) => ({ ...t })),
  );

const preset = (page: Page, id: string) => panel(page).getByLabel("Shock preset").selectOption(id);

const runIrf = async (page: Page) => {
  await runAndWait(page, panel(page).getByRole("button", { name: "Run impulse responses" }));
  await expect(panel(page).getByTestId("sacrifice-ratio")).toBeVisible();
  // Wait for Plotly's first draw before reading trace data.
  await expect(panel(page).locator(".chart .main-svg").first()).toBeVisible();
};

const open = async (page: Page) => {
  await page.goto("/economy/nk3/impulse-responses");
  // Library loaded from the API: the picker holds options.
  await expect(panel(page).getByLabel("Shock preset").locator("option").first()).toBeAttached();
};

test("the picker lists the 11 library presets grouped by kind, without cost_push.permanent", async ({
  page,
}) => {
  await open(page);
  const select = panel(page).getByLabel("Shock preset");
  const values = await select
    .locator("option")
    .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  // Plan D2: four kinds x (one_off, persistent, permanent) minus cost_push.permanent.
  expect([...values].sort()).toEqual(
    [
      "demand.one_off",
      "demand.persistent",
      "demand.permanent",
      "fiscal.one_off",
      "fiscal.persistent",
      "fiscal.permanent",
      "monetary.one_off",
      "monetary.persistent",
      "monetary.permanent",
      "cost_push.one_off",
      "cost_push.persistent",
    ].sort(),
  );
  expect(values).not.toContain("cost_push.permanent");
  const groups = await select
    .locator("optgroup")
    .evaluateAll((gs) => gs.map((g) => (g as HTMLOptGroupElement).label));
  expect(groups).toEqual(["Demand", "Fiscal", "Monetary", "Cost-push"]);
  await expect(select).toHaveValue("demand.one_off");

  // Persistence is offered only for persistent presets, with the default 0.5.
  const rho = panel(page).getByLabel(/^Persistence/);
  await expect(rho).toHaveCount(0);
  await preset(page, "demand.persistent");
  await expect(rho).toHaveValue("0.5");
  await preset(page, "demand.permanent");
  await expect(rho).toHaveCount(0);
  await preset(page, "cost_push.persistent");
  await expect(rho).toBeVisible();
  await preset(page, "monetary.one_off");
  await expect(rho).toHaveCount(0);
  await preset(page, "fiscal.persistent");
  await expect(panel(page)).toContainText(/same channel as demand in this model/i);
});

test("monetary.one_off at the defaults: SR = 1/kappa = 2, proved for this preset", async ({
  page,
}) => {
  await open(page);
  await preset(page, "monetary.one_off");
  await runIrf(page);
  const line = panel(page).getByTestId("sacrifice-ratio");
  // The formula is there twice, typed for screen readers and drawn as a fraction.
  await expect(line).toContainText(/1\/κ.*= 2/);
  await expect(line).toContainText("proved for this preset");
  close(await panel(page).getByTestId("sacrifice-ratio-value").innerText(), 1 / 0.5);

  // The note comes before the metrics, and the zero line is on every chart.
  const noteFirst = await panel(page).evaluate((el) => {
    const note = el.querySelector('[data-testid="illustrative-note"]')!;
    const table = el.querySelector("table")!;
    return !!(note.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(noteFirst).toBe(true);
  await drawsGraphs(panel(page), 4);
  const titles: [string, string][] = [
    ["Output gap response x", "With the shock"],
    ["Inflation gap response π̃", "With the shock"],
    ["Real-rate gap response r̃", "With the shock"],
    ["Unemployment gap response ũ", "With the shock"],
  ];
  for (const [title, name] of titles) {
    const t = await traces(panel(page), title);
    const base = t.find((s) => s.name === "Without the shock")!;
    expect(base.y!.length).toBe(40); // lags 0..39
    expect(base.y!.every((v) => v === 0)).toBe(true);
    expect(base.x).toEqual(Array.from({ length: 40 }, (_, j) => j));
    expect(t.find((s) => s.name === name)!.y!.length).toBe(40);
  }

  // A monetary shock acts through the rule first: x_0 = 0 (the IS curve looks one period back).
  const x = (await traces(panel(page), "Output gap response x")).find(
    (s) => s.name === "With the shock",
  )!;
  expect(Math.abs(x.y![0]!)).toBeLessThan(1e-12);
});

test("monetary.persistent: SR = 1/kappa = 2 for any persistence, and the persistence field is used", async ({
  page,
}) => {
  await open(page);
  await preset(page, "monetary.persistent");
  await panel(page)
    .getByLabel(/^Persistence/)
    .fill("0.3");
  await runIrf(page);
  await expect(panel(page).getByTestId("sacrifice-ratio")).toContainText("proved for this preset");
  close(await panel(page).getByTestId("sacrifice-ratio-value").innerText(), 2);
});

test("demand.one_off: x at lag 0 is 1, at lag 1 is -a phi_pi kappa under phi_x = 0", async ({
  page,
}) => {
  await open(page);
  await preset(page, "demand.one_off");
  await runIrf(page);

  // Defaults (phi_x = 0.5): x_0 = 1, pi_0 = kappa = 0.5, r_0 = 0.75, u_0 = -1/2, x_1 = -0.75.
  // 1e-9 is far above the rounding of a handful of operations on numbers of size 1.
  let x = (await traces(panel(page), "Output gap response x")).find(
    (s) => s.name === "With the shock",
  )!;
  expect(x.x!.slice(0, 3)).toEqual([0, 1, 2]);
  expect(Math.abs(x.y![0]! - 1)).toBeLessThan(1e-9);
  expect(Math.abs(x.y![1]! - -0.75)).toBeLessThan(1e-9);
  const pi = (await traces(panel(page), "Inflation gap response π̃")).find(
    (s) => s.name === "With the shock",
  )!;
  expect(Math.abs(pi.y![0]! - 0.5)).toBeLessThan(1e-9);
  const r = (await traces(panel(page), "Real-rate gap response r̃")).find(
    (s) => s.name === "With the shock",
  )!;
  expect(Math.abs(r.y![0]! - 0.75)).toBeLessThan(1e-9);
  const u = (await traces(panel(page), "Unemployment gap response ũ")).find(
    (s) => s.name === "With the shock",
  )!;
  expect(Math.abs(u.y![0]! - -0.5)).toBeLessThan(1e-9);
  // A one-off shock is temporary: the long-run value of x is 0 and the peak is at lag 0.
  await expect(panel(page).getByTestId("metric-output_gap-steady_state")).toHaveText("0");
  await expect(panel(page).getByTestId("metric-output_gap-peak_lag")).toHaveText("0");
  close(await panel(page).getByTestId("metric-output_gap-peak_value").innerText(), 1);

  // phi_x = 0 (plan R3): x_1 = -a phi_pi kappa = -1 * 0.5 * 0.5 = -0.25 (stable: kappa a phi_pi
  // = 0.25 < 2). The panel reads the page's NK form, so change it there and run again.
  await unfold(page, "Economy and policy rule");
  await page.getByLabel(/^Output response φ_x/).fill("0");
  await runIrf(page);
  // Poll: under load the chart can still hold the previous run's traces for a moment.
  const lagOne = async () => {
    x = (await traces(panel(page), "Output gap response x")).find(
      (s) => s.name === "With the shock",
    )!;
    return Math.abs(x.y![1]! - -0.25);
  };
  await expect.poll(lagOne, { message: "x at lag 1 after the rerun" }).toBeLessThan(1e-9);
  expect(Math.abs(x.y![0]! - 1)).toBeLessThan(1e-9);
});

test("demand.permanent at the defaults has no sacrifice ratio: a reason, not a number", async ({
  page,
}) => {
  await open(page);
  await preset(page, "demand.permanent");
  await runIrf(page);
  // Plan D4: permanent demand raises inflation monotonically (peak at the horizon, no trough), so
  // SR is null; the line says why and never claims the identity.
  const line = panel(page).getByTestId("sacrifice-ratio");
  await expect(line).not.toContainText(/proved for this preset/);
  await expect(panel(page).getByTestId("sacrifice-ratio-value")).toHaveText("—");
  expect((await line.innerText()).trim().length).toBeGreaterThan(0);
  // The long-run value of the inflation gap is 1/(a phi_pi) = 2 (plan R4: pi* = D_p/(a phi_pi)).
  close(await panel(page).getByTestId("metric-inflation_gap-steady_state").innerText(), 2);
});

test("the CSV holds the lag and the four IRFs, made in the browser", async ({ page }) => {
  await open(page);
  await preset(page, "demand.one_off");
  await runIrf(page);
  const download = page.waitForEvent("download");
  await panel(page).getByRole("button", { name: "Download impulse responses (CSV)" }).click();
  const csv = await download;
  expect(csv.suggestedFilename()).toMatch(
    /^economy\.nk3\.impulse_responses_[0-9a-f]{8}_paths\.csv$/,
  );
  const lines = (await readFile((await csv.path())!, "utf8")).trim().split(/\r?\n/);
  // `name [unit]` headers with the backend's units (nk3_irf/model.py UNITS).
  expect(lines[0]).toBe(
    "lag [periods after the shock starts]," +
      "output_gap [log points from potential output (approximately percent)]," +
      "inflation_gap [percentage points per period from the inflation target]," +
      "rate_gap [percentage points per period from the neutral real rate r*]," +
      "unemployment_gap [percentage points from the natural rate of unemployment]",
  );
  // One header and one row per lag 0..39 (default horizon 40).
  expect(lines.length).toBe(1 + 40);
  // The first row is the hand-worked lag 0 of a unit demand one-off (see the header comment).
  const row = lines[1]!.split(",").map(Number);
  const expected = [0, 1, 0.5, 0.75, -0.5];
  expected.forEach((v, i) => expect(Math.abs(row[i]! - v)).toBeLessThan(1e-9));
  expect(lines[40]!.split(",")[0]).toBe("39");
});
