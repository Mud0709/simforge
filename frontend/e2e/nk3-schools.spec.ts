import { readFile } from "node:fs/promises";

import { type Locator, type Page, expect, test } from "@playwright/test";

import { drawsGraphs, showGraph } from "./helpers";

// Roadmap 3.5, slice 3, end to end: browser -> Next.js -> FastAPI -> NumPy
// (docs/plans/ROADMAP_3_5_PLAN.md, D3, D5, D6; slice 3 acceptance). The "Schools of thought"
// panel sits on /economy/nk3 (region "Schools of thought"); its labels and chart titles are those
// of src/components/Nk3SchoolsPanel.test.tsx. The expected numbers are closed forms written here
// from the plan, never read from the app.
//
// The three sets (plan D3 table), one common rule phi_pi = 0.5, phi_x = 0, beta = 2:
//   keynesian a = 0.5, kappa = 0.2;  monetarist a = 1.5, kappa = 0.5;  new_classical a = 1, kappa = 1.5.
// Model (as 3.4 / 3.3): IS x_t = -a r_{t-1} + d_t, PC pi_t = pi_{t-1} + kappa x_t + s_t,
// rule r_t = phi_pi pi_t + phi_x x_t + m_t, Okun u_t = -x_t / beta (all deviations).
// Demand one-off (d_0 = 1, nothing after), by hand:
//   lag 0: x = 1, pi = kappa, r = phi_pi kappa = kappa / 2, u = -1/2;
//   lag 1: x = -a r_0 = -a kappa / 2  -> -0.05, -0.375, -0.75 for the three sets.
// Sacrifice ratio of a monetary one-off (3.4 D4, proved by telescoping the Phillips curve): 1/kappa
// = 5, 2, 2/3.
const SHOWN = 6e-6; // formatSig shows 6 significant figures: relative error under 5e-6
const close = (shown: string, exact: number) =>
  expect(Math.abs(Number(shown.replace("−", "-")) - exact) / Math.abs(exact)).toBeLessThan(SHOWN);

const SETS = [
  { id: "keynesian", name: "Keynesian", a: 0.5, kappa: 0.2 },
  { id: "monetarist", name: "Monetarist", a: 1.5, kappa: 0.5 },
  {
    id: "new_classical",
    // Plan D4: labelled with what the set lacks (rational expectations), so the name says so.
    name: "New Classical (flexible prices, backward-looking expectations)",
    a: 1,
    kappa: 1.5,
  },
] as const;

const panel = (page: Page) => page.getByRole("region", { name: "Schools of thought" });

type Trace = { name?: string; x?: number[]; y?: number[] };
/** The traces handed to a Plotly chart, read from its graph div (as e2e/nk3-irf.spec.ts). */
const traces = async (scope: Locator, title: string) =>
  (await showGraph(scope, title)).evaluate((el) =>
    (el as unknown as { data: Trace[] }).data
      // The dots the answer's letters point at are not one of the sets.
      .filter((t) => t.name !== "Points in the answer")
      .map((t) => ({ ...t })),
  );

const preset = (page: Page, id: string) =>
  panel(page).getByLabel("Shock for the three sets").selectOption(id);

const runSchools = async (page: Page) => {
  await panel(page).getByRole("button", { name: "Compare the three sets" }).click();
  await expect(panel(page).getByRole("table", { name: "School sets" })).toBeVisible();
  // Wait for Plotly's first draw before reading trace data.
  await expect(panel(page).locator(".chart .main-svg").first()).toBeVisible();
};

const open = async (page: Page) => {
  await page.goto("/economy/nk3/schools");
  // Library loaded from the API: the picker holds options.
  await expect(
    panel(page).getByLabel("Shock for the three sets").locator("option").first(),
  ).toBeAttached();
};

test("the framing note is visible before any run and before any chart", async ({ page }) => {
  await open(page);
  const note = panel(page).getByTestId("schools-framing");
  await expect(note).toBeVisible();
  await expect(note).toContainText("what follows if you assume this");
  await expect(note).toContainText("they say nothing about which school is right");
  await expect(panel(page).locator(".chart")).toHaveCount(0);

  await preset(page, "demand.one_off");
  await runSchools(page);
  // Still first after the run: the note comes before every chart and table in the panel.
  const first = await panel(page).evaluate((el) => {
    const n = el.querySelector('[data-testid="schools-framing"]')!;
    const later = [...el.querySelectorAll(".chart, table")];
    return later.length > 0 && later.every((e) => !!(n.compareDocumentPosition(e) & 4));
  });
  expect(first).toBe(true);
});

test("each chart has three lines, one per set, labelled by name; x_0 = 1 and x_1 = -a kappa / 2", async ({
  page,
}) => {
  await open(page);
  await preset(page, "demand.one_off");
  await runSchools(page);

  await drawsGraphs(panel(page), 4);
  const titles = ["Output gap x", "Inflation gap π̃", "Real-rate gap r̃", "Unemployment gap ũ"];
  for (const title of titles) {
    const t = await traces(panel(page), title);
    expect(t.map((s) => s.name)).toEqual(SETS.map((s) => s.name));
    for (const s of t) {
      expect(s.x).toEqual(Array.from({ length: 40 }, (_, j) => j)); // lags 0..39, default horizon
      expect(s.y!.length).toBe(40);
    }
  }
  // The legend names all three sets (read from the drawn chart, not the data).
  const legend = panel(page).locator(".chart").first().locator(".legendtext");
  await expect(legend).toHaveText(SETS.map((s) => s.name));

  // 1e-9 is far above the rounding of a handful of operations on numbers of size 1.
  const x = await traces(panel(page), "Output gap x");
  const pi = await traces(panel(page), "Inflation gap π̃");
  const r = await traces(panel(page), "Real-rate gap r̃");
  const u = await traces(panel(page), "Unemployment gap ũ");
  SETS.forEach((s, i) => {
    expect(Math.abs(x[i]!.y![0]! - 1)).toBeLessThan(1e-9);
    expect(Math.abs(x[i]!.y![1]! - -(s.a * s.kappa) / 2)).toBeLessThan(1e-9);
    expect(Math.abs(pi[i]!.y![0]! - s.kappa)).toBeLessThan(1e-9);
    expect(Math.abs(r[i]!.y![0]! - s.kappa / 2)).toBeLessThan(1e-9);
    expect(Math.abs(u[i]!.y![0]! - -0.5)).toBeLessThan(1e-9);
  });
});

test("the sets table shows all three sets with their a, kappa, assumptions and policy views", async ({
  page,
}) => {
  await open(page);
  await runSchools(page);
  const table = panel(page).getByRole("table", { name: "School sets" });
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(3);
  for (const [i, s] of SETS.entries()) {
    const row = rows.nth(i);
    await expect(row.getByRole("rowheader")).toHaveText(s.name);
    const cells = row.getByRole("cell");
    await expect(cells.nth(0)).toHaveText(String(s.a));
    await expect(cells.nth(1)).toHaveText(String(s.kappa));
    // Assumptions (a list) and policy views (words) are present, not empty.
    expect((await cells.nth(2).locator("li").count()) >= 1).toBe(true);
    expect((await cells.nth(3).innerText()).trim().length).toBeGreaterThan(0);
  }
  await expect(table.getByRole("columnheader", { name: /not modelled here/ })).toBeVisible();
});

test("monetary.one_off: each set's sacrifice ratio is 1/kappa, labelled proved; no ranking", async ({
  page,
}) => {
  await open(page);
  await preset(page, "monetary.one_off");
  await runSchools(page);
  const table = panel(page).getByRole("table", { name: "Metrics by set" });
  const rows = table.locator("tbody tr");
  await expect(rows.locator("th")).toHaveText(SETS.map((s) => s.name)); // historical order
  for (const [i, s] of SETS.entries()) {
    const cell = rows.nth(i).getByRole("cell").nth(4);
    await expect(cell).toContainText("(proved)");
    close((await cell.innerText()).trim().split(/\s/)[0]!, 1 / s.kappa);
  }
});

test("monetary.persistent: the persistence field is used and the ratio stays 1/kappa", async ({
  page,
}) => {
  await open(page);
  await preset(page, "monetary.persistent");
  await panel(page)
    .getByLabel(/^Persistence/)
    .fill("0.3");
  await runSchools(page);
  const rows = panel(page).getByRole("table", { name: "Metrics by set" }).locator("tbody tr");
  for (const [i, s] of SETS.entries()) {
    const cell = rows.nth(i).getByRole("cell").nth(4);
    await expect(cell).toContainText("(proved)");
    close((await cell.innerText()).trim().split(/\s/)[0]!, 1 / s.kappa);
  }
});

test("cost_push.persistent: the sacrifice ratio is measured, never labelled proved", async ({
  page,
}) => {
  await open(page);
  await preset(page, "cost_push.persistent");
  await runSchools(page);
  const rows = panel(page).getByRole("table", { name: "Metrics by set" }).locator("tbody tr");
  for (let i = 0; i < 3; i++) {
    const cell = rows.nth(i).getByRole("cell").nth(4);
    // Either a measured number or a dash with its reason; never the proved identity.
    await expect(cell).not.toContainText("proved");
    await expect(cell).not.toContainText("1/κ");
    const text = (await cell.innerText()).trim();
    expect(text.startsWith("—") || text.includes("(measured)")).toBe(true);
  }
});

test("the CSV holds the lag and the four IRFs of all three sets, made in the browser", async ({
  page,
}) => {
  await open(page);
  await preset(page, "demand.one_off");
  await runSchools(page);
  const download = page.waitForEvent("download");
  await panel(page).getByRole("button", { name: "Download responses by school set (CSV)" }).click();
  const csv = await download;
  expect(csv.suggestedFilename()).toMatch(/^economy\.nk3\.schools_[0-9a-f]{8}_paths\.csv$/);
  const lines = (await readFile((await csv.path())!, "utf8")).trim().split(/\r?\n/);
  // `name [unit]` headers with the backend's units (nk3_irf/model.py UNITS), one block of four
  // per set, in the sets' historical order.
  const units = [
    ["output_gap", "log points from potential output (approximately percent)"],
    ["inflation_gap", "percentage points per period from the inflation target"],
    ["rate_gap", "percentage points per period from the neutral real rate r*"],
    ["unemployment_gap", "percentage points from the natural rate of unemployment"],
  ];
  expect(lines[0]).toBe(
    [
      "lag [periods after the shock starts]",
      ...SETS.flatMap((s) => units.map(([g, u]) => `${s.id}.${g} [${u}]`)),
    ].join(","),
  );
  // One header and one row per lag 0..39 (default horizon 40); 13 columns.
  expect(lines.length).toBe(1 + 40);
  expect(lines[1]!.split(",").length).toBe(13);
  // Lag 0 of a unit demand one-off (see the header comment): x = 1, pi = kappa, r = kappa / 2,
  // u = -1/2, per set; lag 1: x = -a kappa / 2.
  const row0 = lines[1]!.split(",").map(Number);
  const expected0 = [0, ...SETS.flatMap((s) => [1, s.kappa, s.kappa / 2, -0.5])];
  expected0.forEach((v, i) => expect(Math.abs(row0[i]! - v)).toBeLessThan(1e-9));
  const row1 = lines[2]!.split(",").map(Number);
  SETS.forEach((s, i) =>
    expect(Math.abs(row1[1 + 4 * i]! - -(s.a * s.kappa) / 2)).toBeLessThan(1e-9),
  );
  expect(lines[40]!.split(",")[0]).toBe("39");
});
