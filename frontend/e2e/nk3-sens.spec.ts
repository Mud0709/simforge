import { readFile } from "node:fs/promises";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { runAndWait, showGraph, unfold } from "./helpers";

// Roadmap 3.7, slice 3, end to end: browser -> Next.js -> FastAPI -> NumPy -> SQLite
// (docs/plans/ROADMAP_3_7_PLAN.md, D2, D4, D5, R1, R2, R5; slice 3 acceptance). The "Sensitivity"
// panel sits on /economy/nk3 (region "Sensitivity"); its labels, chart titles and test ids are
// those of src/components/Nk3SensitivityPanel.test.tsx.
//
// The references are closed forms written here, not read from the app. With the 3.3 model
// (IS x_t = -a r_{t-1} + d_t, PC pi_t = pi_{t-1} + kappa x_t, rule r_t = phi_pi pi_t + phi_x x_t)
// the state (pi, r) has trace T = 1 - a (kappa phi_pi + phi_x) and determinant D = -a phi_x <= 0, so
// the eigenvalues are real and (R1, proved in the plan):
//   rho(A) = |T|/2 + sqrt(T^2/4 + a phi_x),
// stable iff 0 < kappa a phi_pi < 2 (1 - a phi_x). Its minimum over kappa is at
// kappa* = (1 - a phi_x)/(a phi_pi), where T = 0 and rho = sqrt(a phi_x). The half-life of a
// one-off shock is ln 2 / (-ln rho) (R5; the one-off shock's own decay rate is 0). The sacrifice
// ratio of a one-off demand shock is 1/kappa (R2).
// Defaults: a = 1, kappa = 0.5, phi_pi = 0.5, phi_x = 0.5, beta = 2, so kappa* = 1, rho = sqrt(1/2)
// and the lowest half-life is ln 2 / (-ln sqrt(1/2)) = 2; stable iff kappa < 2.
const BASE = { a: 1, kappa: 0.5, phi_pi: 0.5, phi_x: 0.5, beta: 2 };
type P = typeof BASE;
const rho = ({ a, kappa, phi_pi, phi_x }: P) => {
  const T = 1 - a * (kappa * phi_pi + phi_x);
  return Math.abs(T) / 2 + Math.sqrt((T * T) / 4 + a * phi_x);
};
const stable = ({ a, kappa, phi_pi, phi_x }: P) =>
  kappa * a * phi_pi > 0 && kappa * a * phi_pi < 2 * (1 - a * phi_x);
const halfLife = (p: P) => Math.LN2 / -Math.log(rho(p));
const withP = (over: Partial<P>): P => ({ ...BASE, ...over });

// The sweep grid of the page's defaults: kappa from 0.01 to 5 in 41 points (plan D5).
const N = 41;
const GRID = Array.from({ length: N }, (_, i) => 0.01 + (i * (5 - 0.01)) / (N - 1));
const STABLE = GRID.map((k) => stable(withP({ kappa: k })));
const N_GAPS = STABLE.filter((s) => !s).length;

// formatSig shows 6 significant figures: a shown number agrees with the exact value to a
// relative 5e-6 (worst case, leading digit 1); the references' own rounding is about 1e-15.
const SHOWN = 6e-6;
const num = (shown: string) => Number(shown.replace("−", "-").trim());
const close = (shown: string, exact: number) =>
  expect(Math.abs(num(shown) - exact) / Math.abs(exact)).toBeLessThan(SHOWN);
// A value that is 0 in exact arithmetic: rounding of a few units in the last place of numbers of
// size 1 to 10 is below 1e-14, so 1e-9 is generous.
const zero = (shown: string) => expect(Math.abs(num(shown))).toBeLessThan(1e-9);

const sens = (page: Page) => page.getByRole("region", { name: "Sensitivity", exact: true });
const open = async (page: Page) => {
  await page.goto("/economy/nk3/sensitivity");
  await expect(sens(page).getByRole("button", { name: "Run sensitivity" })).toBeVisible();
  // The Shock select is filled from the library: wait for it.
  await expect(sens(page).getByLabel("Shock", { exact: true }).locator("option")).not.toHaveCount(
    0,
  );
};
const runSens = async (page: Page) => {
  await runAndWait(page, sens(page).getByRole("button", { name: "Run sensitivity" }));
  await expect(sens(page).getByTestId("sens-base")).toBeVisible();
  // Wait for Plotly's first draw before reading trace data.
  await expect(sens(page).locator(".chart .main-svg").first()).toBeVisible();
};
const norm = (s: string) => s.replace(/−/g, "-").replace(/\s+/g, " ").trim();

type Trace = { name?: string; x?: (number | null)[]; y?: (number | null)[] };
/** The traces handed to a Plotly chart, read from its graph div (as e2e/nk3-mc.spec.ts). */
const traces = async (scope: Locator, title: string) =>
  (await showGraph(scope, title)).evaluate((el) =>
    (el as unknown as { data: Trace[] }).data.map((t) => ({
      ...t,
      x: Array.from((t.x ?? []) as ArrayLike<number | null>),
      y: Array.from((t.y ?? []) as ArrayLike<number | null>),
    })),
  );

type Row = { label: string; cells: string[] };
/** The tornado table: per row the row header (symbol and "(tied)") and the cells that follow. */
async function tornadoRows(page: Page): Promise<Row[]> {
  const table = sens(page).getByRole("table", { name: "Tornado values" });
  await expect(table).toBeVisible();
  const rows: Row[] = [];
  for (const tr of await table.locator("tbody tr").all()) {
    rows.push({
      label: norm(await tr.locator("th").innerText()),
      // [rank, low value, high value, outcome at low, outcome at high, swing, note]
      cells: (await tr.locator("td").allInnerTexts()).map(norm),
    });
  }
  return rows;
}

/** An RFC 4180 line (comma separated, quotes doubled inside quoted fields). */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

test("the default run: κ and φ_π tie, the lowest half-life is 2 near κ* = 1, unstable points above κ = 2 are gaps", async ({
  page,
}) => {
  await open(page);
  await runSens(page);

  // --- the base and the closed form ---
  const base = norm(await sens(page).getByTestId("sens-base").innerText());
  expect(base).toContain("Asymptotic half-life at the form's parameters (computed)");
  expect(base).toContain("Exact closed form: ln 2/(-ln r)");
  close(base.match(/\(computed\): (\S+) periods/)![1]!, halfLife(BASE));

  // --- the tornado: values against R1 and R5, ranked by swing, κ and φ_π tied ---
  const moves: (keyof P)[] = ["a", "kappa", "phi_pi", "phi_x", "beta"];
  const ref = moves.map((p) => {
    // delta = 0.1: low and high are p x 0.9 and p x 1.1; none reaches its schema bound.
    const low = halfLife(withP({ [p]: BASE[p] * 0.9 }));
    const high = halfLife(withP({ [p]: BASE[p] * 1.1 }));
    return { p, low, high, swing: Math.abs(high - low) };
  });
  // kappa and phi_pi enter only through c = kappa a phi_pi: their swings are equal (up to rounding).
  const byP = Object.fromEntries(ref.map((r) => [r.p, r]));
  expect(Math.abs(byP.kappa!.swing - byP.phi_pi!.swing)).toBeLessThan(1e-12);
  // The page ranks by swing, largest first, equal swings keeping the order a, κ, φ_π, φ_x, β.
  const symbol: Record<string, string> = {
    a: "a",
    kappa: "κ",
    phi_pi: "φ_π",
    phi_x: "φ_x",
    beta: "β",
  };
  const ranked = [...ref].sort((x, y) => {
    const tie = Math.abs(x.swing - y.swing) <= 1e-12 * Math.max(x.swing, y.swing);
    return tie ? 0 : y.swing - x.swing;
  });
  expect(ranked.map((r) => r.p)).toEqual(["kappa", "phi_pi", "a", "phi_x", "beta"]);
  const rows = await tornadoRows(page);
  expect(rows.map((r) => r.label)).toEqual(["κ (tied)", "φ_π (tied)", "a", "φ_x", "β"]);
  rows.forEach((row, i) => {
    const r = ranked[i]!;
    expect(row.label.startsWith(symbol[r.p]!)).toBe(true);
    expect(row.cells[0]).toBe(String(i + 1));
    close(row.cells[3]!, r.low);
    close(row.cells[4]!, r.high);
    if (r.swing === 0) zero(row.cells[5]!);
    else close(row.cells[5]!, r.swing);
  });
  // β does not enter ρ(A): its bar has no length (R1), and the κ and φ_π bars are equal.
  zero(rows[4]!.cells[5]!);
  expect(rows[0]!.cells.slice(3, 6)).toEqual(rows[1]!.cells.slice(3, 6));

  // The tornado chart: two bar series (low, high), rank 1 on top, both bars of the tied pair marked.
  const tornado = await traces(sens(page), "Tornado: Asymptotic half-life");
  expect(tornado.map((t) => t.name)).toEqual([
    expect.stringMatching(/lowered/),
    expect.stringMatching(/raised/),
  ]);
  // On the graph a parameter goes by its name in the form; the table keeps the symbol.
  expect((tornado[0]!.y as unknown as string[]).slice().reverse()).toEqual([
    "Phillips slope κ (tied)",
    "Inflation response φ_π (tied)",
    "Rate sensitivity a",
    "Output response φ_x",
    "Okun coefficient β",
  ]);

  // --- the sweep of κ over [0.01, 5]: gaps, closed form, extremes ---
  const sweep = await traces(sens(page), "Sweep of κ: Asymptotic half-life");
  const computed = sweep.find((t) => t.name === "Computed")!;
  expect(computed.x).toHaveLength(N);
  computed.x!.forEach((x, i) => expect(Math.abs(x! - GRID[i]!)).toBeLessThan(1e-12));
  // Unstable (kappa >= 2) points are gaps; the others are the half-life of R1 and R5. 1e-9 relative:
  // rho is computed by an eigenvalue solver to about 1e-15, and the half-life amplifies that by
  // 1/(rho |ln rho|), which is at most about 300 on this grid (rho <= 0.9967), so 1e-9 is generous.
  computed.y!.forEach((y, i) => {
    if (!STABLE[i]) expect(y, `kappa ${GRID[i]} is a gap`).toBeNull();
    else expect(Math.abs(y! / halfLife(withP({ kappa: GRID[i]! })) - 1)).toBeLessThan(1e-9);
  });
  // The dashed closed-form line is R5 itself, and is hidden where the computed value is a gap.
  const exact = sweep.find((t) => /exact/i.test(t.name ?? ""))!;
  exact.y!.forEach((y, i) => {
    if (!STABLE[i]) expect(y).toBeNull();
    else expect(Math.abs(y! / halfLife(withP({ kappa: GRID[i]! })) - 1)).toBeLessThan(1e-9);
  });
  expect(N_GAPS).toBe(25); // grid points above 2: indices 16..40
  const gaps = norm(await sens(page).getByTestId("sens-gaps").innerText());
  expect(gaps).toContain(`${N_GAPS} of ${N} sweep points are gaps`);
  expect(gaps).toContain("unstable");

  // The lowest half-life: refined, near κ* = 1, with value 2 (R1). The refinement's κ lies within
  // the plan's engineering bound 2 (xatol + sqrt(eps) |kappa*|) + 1e-9 of κ*, xatol = 1e-6 (upper -
  // lower); 5e-7 more for the 6 digits shown. The value is never below the true minimum 2 (up to the
  // 5e-6 of display rounding), and at most 2 + 8.2 * 0.3 * 1.1e-5 = 2 + 2.7e-5 above it (slope of the
  // half-life in rho at rho = sqrt(1/2) is ln 2/(rho ln^2 rho) = 8.2; of rho in kappa at most 0.3
  // at the corner); 1e-4 leaves a wide margin.
  const min = norm(await sens(page).getByTestId("sens-minimum").innerText());
  const [, minValue, minAt] = min.match(/^Lowest: (\S+) at κ = (\S+) \(/)!;
  expect(min).toContain("refined");
  const kStar = (1 - BASE.a * BASE.phi_x) / (BASE.a * BASE.phi_pi);
  expect(kStar).toBe(1);
  const xatol = 1e-6 * (5 - 0.01);
  expect(Math.abs(num(minAt!) - kStar)).toBeLessThan(
    2 * (xatol + Math.sqrt(2 ** -52) * kStar) + 1e-9 + 5e-7,
  );
  const lowestValue = Math.LN2 / -Math.log(Math.sqrt(BASE.a * BASE.phi_x));
  expect(lowestValue).toBeCloseTo(2, 12);
  expect(num(minValue!)).toBeGreaterThan(lowestValue - 5e-6);
  expect(num(minValue!)).toBeLessThan(lowestValue + 1e-4);
  // It is no worse than the best grid point (display rounding 5e-6).
  const gridBest = Math.min(
    ...GRID.filter((_, i) => STABLE[i]).map((k) => halfLife(withP({ kappa: k }))),
  );
  expect(num(minValue!)).toBeLessThan(gridBest + 5e-6);
  const refined = sweep.find((t) => /^Lowest/.test(t.name ?? ""))!;
  expect(refined.name).toContain("refined");
  expect(Math.abs(refined.x![0]! - num(minAt!))).toBeLessThan(1e-6);

  // The highest half-life is the smallest κ on the grid, where ρ is closest to 1: a grid point at
  // the edge of the range, with R5's value.
  const max = norm(await sens(page).getByTestId("sens-maximum").innerText());
  const [, maxValue, maxAt] = max.match(/^Highest: (\S+) at κ = (\S+) \(/)!;
  close(maxValue!, halfLife(withP({ kappa: 0.01 })));
  expect(num(maxAt!)).toBe(0.01);
  expect(max).toContain("at the edge of the range");
  expect(max).not.toContain("refined");

  // The checks of the run pass (SN-C1 closed form, SN-C2 refinement, SN-C3 base consistency).
  await expect(sens(page).getByTestId("check-SN-C1")).toContainText("Pass");
  await expect(sens(page).getByTestId("check-SN-C2")).toContainText("Pass");
  await expect(sens(page).getByTestId("check-SN-C3")).toContainText("Pass");
  await expect(sens(page).locator(".check-status.fail")).toHaveCount(0);
  await expect(sens(page).getByTestId("sens-stale")).toHaveCount(0);
});

test("the sacrifice ratio of a one-off demand shock: only κ has a bar, the base is 1/κ = 2, unstable points are gaps", async ({
  page,
}) => {
  await open(page);
  await sens(page).getByLabel("Outcome", { exact: true }).selectOption("sacrifice_ratio");
  await runSens(page);

  // The base is 1/κ = 2 (R2) and the closed form is stated.
  const base = norm(await sens(page).getByTestId("sens-base").innerText());
  expect(base).toContain("Sacrifice ratio at the form's parameters (computed)");
  expect(base).toContain("1/κ");
  close(base.match(/\(computed\): (\S+) /)![1]!, 1 / BASE.kappa);

  // κ: low 1/0.45, high 1/0.55; every other parameter's swing is 0 (R2: a, φ_π, φ_x, β do not
  // enter 1/κ), here up to rounding of a few units in the last place (below 1e-9).
  const rows = await tornadoRows(page);
  expect(rows).toHaveLength(5);
  expect(rows[0]!.label).toBe("κ"); // alone: not tied with a bar of length 0
  expect(rows[0]!.cells[0]).toBe("1");
  close(rows[0]!.cells[1]!, 0.45);
  close(rows[0]!.cells[2]!, 0.55);
  close(rows[0]!.cells[3]!, 1 / 0.45);
  close(rows[0]!.cells[4]!, 1 / 0.55);
  close(rows[0]!.cells[5]!, 1 / 0.45 - 1 / 0.55);
  expect(
    rows
      .slice(1)
      .map((r) => r.label.replace(" (tied)", ""))
      .sort(),
  ).toEqual(["a", "β", "φ_x", "φ_π"].sort());
  for (const r of rows.slice(1)) {
    zero(r.cells[5]!);
    // Both sides equal the base 2 (relative 6e-6: 6 digits shown).
    close(r.cells[3]!, 1 / BASE.kappa);
    close(r.cells[4]!, 1 / BASE.kappa);
  }
  expect(rows.filter((r) => Math.abs(num(r.cells[5]!)) > 1e-9)).toHaveLength(1);

  // The sweep of κ over [0.01, 5]: 1/κ where stable (relative 1e-9: a ratio of two sums of 40
  // terms, rounding about 1e-15), a gap where unstable, with the reason.
  const sweep = await traces(sens(page), "Sweep of κ: Sacrifice ratio");
  const computed = sweep.find((t) => t.name === "Computed")!;
  computed.y!.forEach((y, i) => {
    if (!STABLE[i]) expect(y, `kappa ${GRID[i]} is a gap`).toBeNull();
    else expect(Math.abs(y! * GRID[i]! - 1)).toBeLessThan(1e-9);
  });
  const gaps = norm(await sens(page).getByTestId("sens-gaps").innerText());
  expect(gaps).toContain(`${N_GAPS} of ${N} sweep points are gaps`);
  expect(gaps).toContain("unstable");

  // 1/κ falls with κ: the lowest is at the largest stable grid κ, next to a gap (so not refined),
  // the highest at κ = 0.01, with value 100.
  const lastStable = GRID[STABLE.lastIndexOf(true)]!;
  const min = norm(await sens(page).getByTestId("sens-minimum").innerText());
  const [, minValue, minAt] = min.match(/^Lowest: (\S+) at κ = (\S+) \(/)!;
  close(minValue!, 1 / lastStable);
  close(minAt!, lastStable);
  expect(min).toContain("next to a gap");
  expect(min).not.toContain("refined");
  const max = norm(await sens(page).getByTestId("sens-maximum").innerText());
  const [, maxValue, maxAt] = max.match(/^Highest: (\S+) at κ = (\S+) \(/)!;
  close(maxValue!, 100);
  expect(num(maxAt!)).toBe(0.01);
  expect(max).toContain("at the edge of the range");
});

test("the CSV holds the tornado and the sweep at full precision, null cells empty, made in the browser", async ({
  page,
}) => {
  await open(page);
  await runSens(page);

  // --- the sweep ---
  const sweepDownload = page.waitForEvent("download");
  await sens(page)
    .getByRole("button", { name: /^Download Sweep of kappa from 0.01 to 5 \(CSV\)$/ })
    .click();
  const sweepCsv = await sweepDownload;
  expect(sweepCsv.suggestedFilename()).toMatch(
    /^economy\.nk3\.sensitivity_[0-9a-f]{8}_sweep\.csv$/,
  );
  const sweepLines = (await readFile((await sweepCsv.path())!, "utf8")).trim().split(/\r?\n/);
  const head = splitCsv(sweepLines[0]!).map((h) => h.replace(/ \[.*$/, ""));
  expect(head).toEqual([
    "kappa",
    "computed asymptotic_half_life (periods)",
    "exact asymptotic_half_life (periods)",
    "reason",
  ]);
  expect(sweepLines).toHaveLength(1 + N);
  let empty = 0;
  sweepLines.slice(1).forEach((line, i) => {
    const [x, y, exactY, reason] = splitCsv(line);
    // Full precision in the file: the grid is exact to a few units in the last place (1e-12), and
    // the half-life to 1e-9 relative (see the first test).
    expect(Math.abs(Number(x) - GRID[i]!)).toBeLessThan(1e-12);
    if (STABLE[i]) {
      const h = halfLife(withP({ kappa: GRID[i]! }));
      expect(Math.abs(Number(y) / h - 1)).toBeLessThan(1e-9);
      expect(Math.abs(Number(exactY) / h - 1)).toBeLessThan(1e-9);
      expect(reason).toBe("");
    } else {
      expect(y).toBe("");
      expect(reason).toContain("unstable");
      empty++;
    }
  });
  expect(empty).toBe(N_GAPS);

  // --- the tornado ---
  const tornadoDownload = page.waitForEvent("download");
  await sens(page)
    .getByRole("button", { name: /^Download Tornado of Asymptotic half-life/ })
    .click();
  const tornadoCsv = await tornadoDownload;
  expect(tornadoCsv.suggestedFilename()).toMatch(
    /^economy\.nk3\.sensitivity_[0-9a-f]{8}_tornado\.csv$/,
  );
  const lines = (await readFile((await tornadoCsv.path())!, "utf8")).trim().split(/\r?\n/);
  const names = splitCsv(lines[0]!).map((h) => h.replace(/ \[.*$/, ""));
  expect(names).toEqual([
    "parameter",
    "rank",
    "base_parameter_value",
    "low_parameter_value",
    "high_parameter_value",
    "low asymptotic_half_life (periods)",
    "high asymptotic_half_life (periods)",
    "swing",
    "tied",
    "note",
  ]);
  const rows = lines.slice(1).map(splitCsv);
  expect(rows.map((r) => r[0])).toEqual(["kappa", "phi_pi", "a", "phi_x", "beta"]);
  expect(rows.map((r) => r[1])).toEqual(["1", "2", "3", "4", "5"]);
  expect(rows.map((r) => r[8])).toEqual(["yes", "yes", "no", "no", "no"]);
  for (const r of rows) {
    const p = r[0] as keyof P;
    expect(Math.abs(Number(r[2]) - BASE[p])).toBeLessThan(1e-12);
    expect(Math.abs(Number(r[3]) - BASE[p] * 0.9)).toBeLessThan(1e-12);
    expect(Math.abs(Number(r[4]) - BASE[p] * 1.1)).toBeLessThan(1e-12);
    const low = halfLife(withP({ [p]: BASE[p] * 0.9 }));
    const high = halfLife(withP({ [p]: BASE[p] * 1.1 }));
    expect(Math.abs(Number(r[5]) / low - 1)).toBeLessThan(1e-9);
    expect(Math.abs(Number(r[6]) / high - 1)).toBeLessThan(1e-9);
    // The swing is |high - low|: both are about 4, each good to 1e-9 relative, so 1e-8 absolute.
    expect(Math.abs(Number(r[7]) - Math.abs(high - low))).toBeLessThan(1e-8);
  }
});

// Save -> reopen from ?run= (the sensitivity panel takes its inputs; nothing runs until Run).
// Input values no other test uses; the run is found by the id in the API's response, so parallel
// tests cannot clash. kappa a phi_pi = 0.45 * 1.15 * 0.65 = 0.336 < 2 (1 - a phi_x) = 2 (1 -
// 0.4025) = 1.195, so the base is stable and the run is accepted.
test("a run reopens from ?run= with its inputs in the form and the panel, and runs again to the same base", async ({
  page,
}) => {
  await open(page);
  // The range follows the parameter: choosing φ_x starts from all of its range 0 to 5, β from
  // 0.5 to 10, and κ again from 0.01 to 5 (the Nk3Parameters bounds).
  const field = (label: RegExp) => sens(page).getByLabel(label);
  await sens(page).getByLabel("Parameter to sweep").selectOption("phi_x");
  await expect(field(/^Sweep from/)).toHaveValue("0");
  await expect(field(/^Sweep to/)).toHaveValue("5");
  await sens(page).getByLabel("Parameter to sweep").selectOption("beta");
  await expect(field(/^Sweep from/)).toHaveValue("0.5");
  await expect(field(/^Sweep to/)).toHaveValue("10");
  await sens(page).getByLabel("Parameter to sweep").selectOption("kappa");
  await expect(field(/^Sweep from/)).toHaveValue("0.01");
  await expect(field(/^Sweep to/)).toHaveValue("5");

  await unfold(page, "Economy and policy rule");
  await page.getByLabel(/^Rate sensitivity a/).fill("1.15");
  await page.getByLabel(/^Phillips slope κ/).fill("0.45");
  await page.getByLabel(/^Inflation response φ_π/).fill("0.65");
  await page.getByLabel(/^Output response φ_x/).fill("0.35");
  await page.getByLabel(/^Okun coefficient β/).fill("2.2");
  await sens(page).getByLabel("Outcome", { exact: true }).selectOption("cumulative_output");
  await sens(page).getByLabel("Shock", { exact: true }).selectOption("monetary.persistent");
  await field(/^Shock persistence/).fill("0.35");
  await field(/^Horizon/).fill("33");
  await field(/^Tornado change/).fill("0.2");
  await sens(page).getByLabel("Parameter to sweep").selectOption("phi_pi");
  await field(/^Sweep from/).fill("0.1");
  await field(/^Sweep to/).fill("3");
  await field(/^Sweep points/).fill("21");

  const saved = page.waitForResponse(
    (r) => r.url().includes("/economy/nk3/sensitivity/simulate") && r.request().method() === "POST",
  );
  await runSens(page);
  const response = await saved;
  expect(response.ok()).toBe(true);
  const runId = ((await response.json()) as { metadata: { run_id: string } }).metadata.run_id;
  const firstBase = norm(await sens(page).getByTestId("sens-base").innerText());

  // Reopen: a fresh page, the stored inputs fill the NK form and the panel, and its result is back.
  await page.goto(`/economy/nk3/sensitivity?run=${runId}`);
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  await expect(page.getByLabel(/^Rate sensitivity a/)).toHaveValue("1.15");
  await expect(page.getByLabel(/^Phillips slope κ/)).toHaveValue("0.45");
  await expect(page.getByLabel(/^Inflation response φ_π/)).toHaveValue("0.65");
  await expect(page.getByLabel(/^Output response φ_x/)).toHaveValue("0.35");
  await expect(page.getByLabel(/^Okun coefficient β/)).toHaveValue("2.2");
  await expect(sens(page).getByLabel("Outcome", { exact: true })).toHaveValue("cumulative_output");
  await expect(sens(page).getByLabel("Shock", { exact: true })).toHaveValue("monetary.persistent");
  await expect(field(/^Shock persistence/)).toHaveValue("0.35");
  await expect(field(/^Horizon/)).toHaveValue("33");
  await expect(field(/^Tornado change/)).toHaveValue("0.2");
  await expect(sens(page).getByLabel("Parameter to sweep")).toHaveValue("phi_pi");
  await expect(field(/^Sweep from/)).toHaveValue("0.1");
  await expect(field(/^Sweep to/)).toHaveValue("3");
  await expect(field(/^Sweep points/)).toHaveValue("21");
  await expect(sens(page).getByRole("table", { name: "Tornado values" })).toBeVisible();
  expect(norm(await sens(page).getByTestId("sens-base").innerText())).toBe(firstBase);

  // Run again: the same inputs give the same base (the model is deterministic), no stale note.
  await runSens(page);
  expect(norm(await sens(page).getByTestId("sens-base").innerText())).toBe(firstBase);
  await expect(sens(page).getByTestId("sens-stale")).toHaveCount(0);
});
