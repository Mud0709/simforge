import { readFile } from "node:fs/promises";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { drawsGraphs, showGraph, unfold } from "./helpers";

// Roadmap 3.6, slice 3, end to end: browser -> Next.js -> FastAPI -> NumPy
// (docs/plans/ROADMAP_3_6_PLAN.md, D2, D3, D5, D6, D8; slice 3 acceptance). The "Monte Carlo"
// panel sits on /economy/nk3 (region "Monte Carlo"); its labels and chart titles are those of
// src/components/Nk3MonteCarloPanel.test.tsx.
//
// The exact standard deviations are an independent reference written here (plan R2), not read
// from the app. Model (3.3): IS x_t = -a r_{t-1} + d_t, PC pi_t = pi_{t-1} + kappa x_t,
// rule r_t = phi_pi pi_t + phi_x x_t, Okun u_t = -x_t / beta. A random demand shock is
// e_t = rho e_{t-1} + sigma eta_t, e_0 = 0, eta_t ~ N(0, 1) independent. By linearity
// y_t = sum_{j=1..t} g_{t-j} sigma eta_j, where g is the response of y to a unit demand shock
// that decays as rho^l (d_l = rho^l, l = 0, 1, ...), so Var y_t = sigma^2 sum_{l=0..t-1} g_l^2.
// Defaults: a = 1, kappa = 0.5, phi_pi = 0.5, phi_x = 0.5, beta = 2.
const PARAMS = { a: 1, kappa: 0.5, phi_pi: 0.5, phi_x: 0.5, beta: 2 };
function exactSd(rho: number, sigma: number, t: number) {
  const { a, kappa, phi_pi, phi_x, beta } = PARAMS;
  let r = 0;
  let pi = 0;
  const sum = { x: 0, pi: 0, r: 0, u: 0 };
  for (let l = 0; l < t; l++) {
    const x = -a * r + rho ** l;
    pi = pi + kappa * x;
    r = phi_pi * pi + phi_x * x;
    sum.x += x * x;
    sum.pi += pi * pi;
    sum.r += r * r;
    sum.u += (x / beta) ** 2;
  }
  const s = (v: number) => sigma * Math.sqrt(v);
  return { x: s(sum.x), pi: s(sum.pi), r: s(sum.r), u: s(sum.u) };
}
const GAPS = ["output_gap", "inflation_gap", "rate_gap", "unemployment_gap"] as const;
const ROWS = ["Output gap x", "Inflation gap π̃", "Real-rate gap r̃", "Unemployment gap ũ"];
const REF_KEYS = ["x", "pi", "r", "u"] as const;
// Phi^-1(0.95) and Phi^-1(0.75) are standard values (plan D5): the exact 90 % band is mean +- z sd.
const Z95 = 1.6448536269514722;

// formatSig shows 6 significant figures: a shown number agrees with the exact value to a
// relative 5e-6 (worst case, leading digit 1); the reference's own rounding is about 1e-15.
const SHOWN = 6e-6;
const num = (shown: string) => Number(shown.replace("−", "-").trim());
const close = (shown: string, exact: number) =>
  expect(Math.abs(num(shown) - exact) / Math.abs(exact)).toBeLessThan(SHOWN);

const mc = (page: Page) => page.getByRole("region", { name: "Monte Carlo" });
const open = async (page: Page) => {
  await page.goto("/economy/nk3/monte-carlo");
  await expect(mc(page).getByRole("button", { name: "Run Monte Carlo" })).toBeVisible();
};
const field = (page: Page, label: RegExp) => mc(page).getByLabel(label);
const set = async (page: Page, label: RegExp, value: string) => field(page, label).fill(value);
const runMc = async (page: Page, seed: string) => {
  await mc(page).getByRole("button", { name: "Run Monte Carlo" }).click();
  // The tag names the seed of the result on screen: wait for this run's, not an earlier one.
  await expect(mc(page).getByTestId("mc-tag")).toContainText(new RegExp(`seed\\D*${seed}\\b`));
  // Wait for Plotly's first draw before reading trace data.
  await expect(mc(page).locator(".chart .main-svg").first()).toBeVisible();
};

type Row = { label: string; cells: string[] };
/** The final-period table: its column headers and, per series, the cells (row header apart). */
async function finalTable(page: Page) {
  const table = mc(page).getByRole("table", { name: /^Final period/ });
  await expect(table).toBeVisible();
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const heads = (await table.locator("thead th").allInnerTexts()).map(norm);
  const rows: Row[] = [];
  for (const tr of await table.locator("tbody tr").all()) {
    rows.push({
      label: norm(await tr.locator("th").innerText()),
      cells: (await tr.locator("td").allInnerTexts()).map(norm),
    });
  }
  const col = (re: RegExp) => {
    const i = heads.findIndex((h) => re.test(h));
    expect(i, `column ${re}`).toBeGreaterThan(0);
    return i - 1; // td index: the row header is not a td
  };
  return {
    heads,
    rows,
    iMean: col(/mean.*estimate/i),
    iMeanExact: col(/mean.*exact/i),
    iSd: col(/^sd.*estimate/i),
    iSdExact: col(/^sd.*exact/i),
    iInside: col(/inside|coverage/i),
  };
}

type Trace = { name?: string; x?: number[]; y?: number[]; line?: { dash?: string } };
/** The traces handed to a Plotly chart, read from its graph div (as e2e/nk3-irf.spec.ts). */
const traces = async (scope: Locator, title: string) =>
  (await showGraph(scope, title)).evaluate((el) =>
    (el as unknown as { data: Trace[] }).data.map((t) => ({
      ...t,
      x: Array.from((t.x ?? []) as ArrayLike<number>),
      y: Array.from((t.y ?? []) as ArrayLike<number>),
    })),
  );

test("the defaults run: four fan charts, the exact sd from the model, estimates near it, labelled with N and the seed", async ({
  page,
}) => {
  await open(page);
  await runMc(page, "12345");
  const tag = (await mc(page).getByTestId("mc-tag").innerText()).replace(/\s+/g, " ");
  expect(tag).toContain("Monte Carlo estimate");
  expect(tag).toMatch(/N\D*2000\b/);
  expect(tag).toMatch(/seed\D*12345\b/);
  expect(tag).toMatch(/pointwise/i);

  const N = 2000;
  const ref = exactSd(0.8, 1, 40); // default horizon 40, rho 0.8, sigma 1
  const t = await finalTable(page);
  expect(t.rows.map((r) => r.label)).toEqual(ROWS);
  t.rows.forEach((row, i) => {
    const sd = ref[REF_KEYS[i]!];
    // The exact sd is the model's: it agrees with the independent recursion to the 6 digits shown.
    close(row.cells[t.iSdExact]!, sd);
    expect(row.cells[t.iMeanExact]).toBe("0");
    // The estimates are random: tolerances are 6 standard errors at N = 2000 (false alarm about
    // 2e-9 each at any fixed seed, as the page's own checks use 4.9). Sample mean: se = sd/sqrt(N);
    // sample sd: se is about sd/sqrt(2 (N - 1)) for Gaussian draws; coverage of the exact 90 %
    // band: Binomial(N, 0.9), se = sqrt(N 0.9 0.1).
    expect(Math.abs(num(row.cells[t.iMean]!))).toBeLessThan((6 * sd) / Math.sqrt(N));
    expect(Math.abs(num(row.cells[t.iSd]!) / sd - 1)).toBeLessThan(6 / Math.sqrt(2 * (N - 1)));
    const inside = Number(row.cells[t.iInside]!.match(/^(\d+)/)![1]);
    expect(Math.abs(inside - 0.9 * N)).toBeLessThan(6 * Math.sqrt(N * 0.9 * 0.1));
    expect(row.cells[t.iInside]).toContain(String(N));
    // The estimate is a different number from the exact one (it moves with the seed).
    expect(row.cells[t.iSd]).not.toBe(row.cells[t.iSdExact]);
  });

  // Four charts; each has the exact 90 % band dashed, equal to mean 0 +- z sd at every period.
  await drawsGraphs(mc(page), 4);
  for (const [i, title] of [
    "Output gap x",
    "Inflation gap π̃",
    "Real-rate gap r̃",
    "Unemployment gap ũ",
  ].entries()) {
    const tr = await traces(mc(page), title);
    const exact = tr.filter((s) => /exact/i.test(s.name ?? ""));
    expect(exact).toHaveLength(2);
    for (const s of exact) {
      expect(s.line?.dash).toBe("dash");
      expect(s.y!.length).toBe(40);
      expect(s.x![s.x!.length - 1]).toBe(40);
    }
    const sd40 = ref[REF_KEYS[i]!];
    const last = exact.map((s) => s.y![s.y!.length - 1]!).sort((p, q) => p - q);
    expect(Math.abs(last[0]! + Z95 * sd40) / sd40).toBeLessThan(1e-9);
    expect(Math.abs(last[1]! - Z95 * sd40) / sd40).toBeLessThan(1e-9);
    // Five sample paths and the five quantile traces are drawn besides the exact band.
    expect(tr.length).toBeGreaterThanOrEqual(2 + 5 + 5);
  }

  // The checks include a statistical test, labelled as such, and it passes on the defaults.
  await unfold(mc(page), "Full results, checks and assumptions");
  await expect(mc(page).getByText("Statistical test").first()).toBeVisible();
  await expect(mc(page).locator(".check-status.fail")).toHaveCount(0);
});

test("the same seed gives the same final-period numbers twice; another seed changes the estimates but not the exact sd", async ({
  page,
}) => {
  // sigma = 2 and rho = 0.5 (not the defaults), so a sigma used as a variance would show.
  const setup = async () => {
    await open(page);
    await set(page, /^Persistence/, "0.5");
    await set(page, /^Standard deviation/, "2");
    await set(page, /^Number of paths/, "300");
    await set(page, /^Horizon/, "12");
  };
  await setup();
  await set(page, /^Seed/, "31415");
  await runMc(page, "31415");
  const first = await finalTable(page);

  // A fresh page, the same inputs: identical numbers (all cells, as shown at 6 digits).
  await setup();
  await set(page, /^Seed/, "31415");
  await runMc(page, "31415");
  const again = await finalTable(page);
  expect(again.rows).toEqual(first.rows);

  // Exact sd against the independent recursion (sigma = 2, rho = 0.5, period 12).
  const ref = exactSd(0.5, 2, 12);
  first.rows.forEach((row, i) => close(row.cells[first.iSdExact]!, ref[REF_KEYS[i]!]));

  // Another seed on the same page: every estimate moves, no exact value does.
  await set(page, /^Seed/, "2718");
  await runMc(page, "2718");
  const other = await finalTable(page);
  other.rows.forEach((row, i) => {
    const before = first.rows[i]!;
    expect(row.cells[other.iMean], `${row.label} mean`).not.toBe(before.cells[first.iMean]);
    expect(row.cells[other.iSd], `${row.label} sd`).not.toBe(before.cells[first.iSd]);
    expect(row.cells[other.iSdExact]).toBe(before.cells[first.iSdExact]);
    expect(row.cells[other.iMeanExact]).toBe("0");
  });

  // Back to the first seed on the same page: the first numbers again.
  await set(page, /^Seed/, "31415");
  await runMc(page, "31415");
  expect((await finalTable(page)).rows).toEqual(first.rows);
});

test("the tag shows N and the seed, also for New seed and for the largest seed", async ({
  page,
}) => {
  await open(page);
  await set(page, /^Number of paths/, "250");
  await set(page, /^Horizon/, "8");
  await set(page, /^Seed/, "424242");
  await runMc(page, "424242");
  const tag = (await mc(page).getByTestId("mc-tag").innerText()).replace(/\s+/g, " ");
  expect(tag).toMatch(/N\D*250\b/);
  expect(tag).toMatch(/seed\D*424242\b/);

  // New seed writes a whole number in [0, 2^53 - 1] into the field; the run uses and shows it.
  await mc(page).getByRole("button", { name: "New seed" }).click();
  const drawn = await field(page, /^Seed/).inputValue();
  expect(drawn).toMatch(/^\d+$/);
  expect(Number.isSafeInteger(Number(drawn))).toBe(true);
  await runMc(page, drawn);

  // The largest allowed seed, 2^53 - 1, goes through the real API and comes back unchanged.
  await set(page, /^Seed/, "9007199254740991");
  await runMc(page, "9007199254740991");
  // One above is refused before any request: no new result, the field is flagged.
  await set(page, /^Seed/, "9007199254740992");
  await mc(page).getByRole("button", { name: "Run Monte Carlo" }).click();
  await expect(field(page, /^Seed/)).toHaveAttribute("aria-invalid", "true");
  await expect(mc(page).getByTestId("mc-tag")).toContainText("9007199254740991");
});

test("the CSV holds the period, the estimates, the exact sd and the exact band, made in the browser", async ({
  page,
}) => {
  await open(page);
  await set(page, /^Persistence/, "0.5");
  await set(page, /^Standard deviation/, "2");
  await set(page, /^Number of paths/, "200");
  await set(page, /^Horizon/, "6");
  await set(page, /^Seed/, "99");
  await runMc(page, "99");
  const download = page.waitForEvent("download");
  await mc(page)
    .getByRole("button", { name: /^Download .*\(CSV\)$/ })
    .click();
  const csv = await download;
  expect(csv.suggestedFilename()).toMatch(/^economy\.nk3\.monte_carlo_[0-9a-f]{8}_.+\.csv$/);
  const lines = (await readFile((await csv.path())!, "utf8")).trim().split(/\r?\n/);
  // Headers are `name [unit]`; the name is what is before the unit.
  const names = lines[0]!.split(",").map((h) => h.replace(/ \[.*$/, ""));
  expect(names[0]).toBe("period");
  for (const g of GAPS) {
    for (const f of [
      "mean",
      "sd",
      "q05",
      "q25",
      "q50",
      "q75",
      "q95",
      "exact_sd",
      "exact_lower_90",
      "exact_upper_90",
      "coverage_90",
    ]) {
      expect(names, `${g}.${f}`).toContain(`${g}.${f}`);
    }
  }
  const at = (n: string) => names.indexOf(n);
  const rows = lines.slice(1).map((l) => l.split(","));
  const periods = rows.map((r) => Number(r[0]));
  expect(periods[periods.length - 1]).toBe(6);
  expect(periods).toEqual([...periods].sort((p, q) => p - q));
  let checked = 0;
  for (const r of rows) {
    const p = Number(r[0]);
    if (p < 1) continue;
    const ref = exactSd(0.5, 2, p);
    GAPS.forEach((g, i) => {
      const sd = ref[REF_KEYS[i]!];
      // Full precision in the file: the recursion's rounding is about 1e-15, so 1e-9 is generous.
      expect(Math.abs(Number(r[at(`${g}.exact_sd`)]) / sd - 1)).toBeLessThan(1e-9);
      expect(Math.abs(Number(r[at(`${g}.exact_upper_90`)]) / (Z95 * sd) - 1)).toBeLessThan(1e-9);
      expect(Math.abs(Number(r[at(`${g}.exact_lower_90`)]) / (-Z95 * sd) - 1)).toBeLessThan(1e-9);
      // Estimated quantiles are ordered.
      const q = ["q05", "q25", "q50", "q75", "q95"].map((f) => Number(r[at(`${g}.${f}`)]));
      expect([...q].sort((a, b) => a - b)).toEqual(q);
    });
    checked++;
  }
  expect(checked).toBe(6);
});
