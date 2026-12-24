import { readFile } from "node:fs/promises";

import { expect, test, type Page, type Response } from "@playwright/test";

import { logRow, showGraph, shownRunId } from "./helpers";

// Full stack for the long-run orbit integrator comparison (roadmap 4.4, slice 3): browser ->
// Next.js -> FastAPI -> four integrators against the Kepler reference -> SQLite. The builder's
// contract is in src/components/IntegratorOrbitsLab.test.tsx. What is read back from the page is
// compared with the API response the page itself received (intercepted), and the physics is
// checked against bounds worked here by hand, never against pixels.
//
// Hand-worked bounds, earth_sun (e = 0.0167), N steps per orbit, theta = 2 pi / N the angle swept
// per step:
//  - velocity Verlet is second order and symplectic: its energy error stays bounded by a constant
//    times theta^2 (Hairer, Lubich, Wanner, "Geometric Numerical Integration", ch. IX). With
//    C = 1 the bound is (2 pi / 100)^2 = 3.9e-3 at N = 100 and (2 pi / 1000)^2 = 3.9e-5 at
//    N = 1000; the measured values are 7e-5 and 7e-7, so C = 1 is a generous, deliberate margin.
//  - symplectic Euler is first order: bounded by C theta = 2 pi / N = 6.3e-2 at N = 100 (C = 1).
//  - forward Euler is not symplectic: it is the observed behaviour (not a bound) that its energy
//    error keeps growing, reaching order 1 within 20 orbits; the test asserts growth and size.
const API_SIMULATE = /\/api\/v1\/physics\/orbits\/integrators\/simulate$/;
const ENERGY = "Largest energy error against orbit";

type Run = {
  method: string;
  steps_per_orbit: number;
  stop_reason: string | null;
  orbits_completed: number;
  max_abs_energy_error: number;
  max_position_error: number;
  orbit_ends: { orbit: number[]; energy_error: number[] };
  growth: { quantity: string; slope: number | null; label: string }[];
};
type Body = { runs: Run[]; orbits: number; steps_per_orbit: number[]; methods: string[] };

const region = (page: Page, name: string) => page.getByRole("region", { name });

/** Press "Run study" and return the API response the page received. */
async function runStudy(page: Page): Promise<Body> {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r: Response) => API_SIMULATE.test(r.url()) && r.request().method() === "POST",
    ),
    page.getByRole("button", { name: "Run study" }).click(),
  ]);
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as Body;
}

const run = (body: Body, method: string, n: number): Run => {
  const r = body.runs.find((x) => x.method === method && x.steps_per_orbit === n);
  if (!r) throw new Error(`no run ${method}@${n} in the response`);
  return r;
};

test("the integrators page is reached from the orbits page and the guide", async ({ page }) => {
  await page.goto("/guide");
  await expect(page.locator('main a[href="/physics/orbits/integrators"]').first()).toBeVisible();

  await page.goto("/physics/orbits");
  await page.locator('main a[href="/physics/orbits/integrators"]').first().click();
  await expect(page).toHaveURL(/\/physics\/orbits\/integrators$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Long-run integrator comparison",
  );
});

test("earth_sun: four energy-error curves on a log axis; Euler grows, Verlet stays bounded", async ({
  page,
}) => {
  await page.goto("/physics/orbits/integrators");
  await page.getByRole("button", { name: "Earth and Sun", exact: true }).click();
  await page.getByLabel(/^Steps per orbit/).fill("100, 1000");
  const body = await runStudy(page);
  expect(body.orbits).toBe(20);
  expect(body.runs).toHaveLength(8);

  // The chart exists, is drawn, and its y axis is logarithmic (read from Plotly's own state).
  const chart = await showGraph(region(page, "Visualisation"), ENERGY);
  const state = await chart.evaluate((el) => {
    const gd = el as unknown as {
      data: { name?: string; y?: number[] }[];
      _fullLayout: { yaxis: { type: string } };
    };
    return {
      axis: gd._fullLayout.yaxis.type,
      traces: gd.data.map((t) => ({ name: t.name ?? "", y: (t.y ?? []).filter((v) => v > 0) })),
    };
  });
  expect(state.axis).toBe("log");
  // Each of the four methods has a curve; every plotted value is positive (log axis).
  for (const m of ["euler", "rk4", "symplectic_euler", "velocity_verlet"]) {
    const mine = state.traces.filter((t) =>
      new RegExp(`^${m.replace("_", " ")}(\\W|$)`, "i").test(t.name),
    );
    expect(mine.length, `curves of ${m}`).toBeGreaterThan(0);
    expect(mine.every((t) => t.y.length > 0)).toBe(true);
  }

  // Euler grows, from the API data the page drew (N = 100): orbit 20 above orbit 1, order 1.
  const euler = run(body, "euler", 100).orbit_ends.energy_error.map(Math.abs);
  expect(euler[20]!).toBeGreaterThan(euler[1]!);
  expect(euler[20]!).toBeGreaterThan(0.1);
  // Verlet stays within C theta^2, symplectic Euler within C theta (C = 1, see the header), at
  // every orbit end, and Euler is at least 1000 times worse than Verlet at the same N.
  for (const n of [100, 1000]) {
    const th = (2 * Math.PI) / n;
    for (const e of run(body, "velocity_verlet", n).orbit_ends.energy_error) {
      expect(Math.abs(e)).toBeLessThan(th * th);
    }
    for (const e of run(body, "symplectic_euler", n).orbit_ends.energy_error) {
      expect(Math.abs(e)).toBeLessThan(th);
    }
    expect(run(body, "euler", n).max_abs_energy_error).toBeGreaterThan(
      1000 * run(body, "velocity_verlet", n).max_abs_energy_error,
    );
  }
  // The other charts of the page are drawn too.
  for (const name of [
    "Angular-momentum error against orbit",
    "Phase error against orbit",
    "Last orbit against the exact ellipse",
  ]) {
    await showGraph(region(page, "Visualisation"), name);
  }
});

test("the fitted slopes are all labelled 'observed (fitted)', one row per run", async ({
  page,
}) => {
  await page.goto("/physics/orbits/integrators");
  await page.getByLabel(/^Steps per orbit/).fill("100, 1000");
  const body = await runStudy(page);
  let fitted = 0;
  for (const r of body.runs) {
    const row = region(page, "Results").getByTestId(`growth-${r.method}-${r.steps_per_orbit}`);
    await expect(row).toBeVisible();
    const text = (await row.innerText()).replaceAll(/\s+/g, " ");
    // One label for each slope the backend fitted (a null slope carries none).
    const expected = r.growth.filter((g) => g.slope !== null).length;
    expect((text.match(/observed \(fitted\)/g) ?? []).length).toBe(expected);
    fitted += expected;
  }
  // A 20-orbit run without a stop has twenty orbit ends to fit: all 8 runs have fitted slopes.
  expect(fitted).toBeGreaterThanOrEqual(8);
});

test("a run that stops early shows its reason and the orbit reached", async ({ page }) => {
  // eccentric_0_7 (a = 1 au, e = 0.7) at 40 steps per orbit: found by running the backend study
  // (checked before this test was written): Euler, symplectic Euler and Verlet escape before
  // finishing orbit 1 and RK4 after 4 orbits; the rest of the 20 orbits is not run. (No real
  // request was found that stops by "close_encounter"; the page writes any reason the same way.)
  await page.goto("/physics/orbits/integrators");
  await page.getByRole("button", { name: "eccentric (e = 0.7)", exact: true }).click();
  await page.getByLabel(/^Steps per orbit/).fill("40");
  const body = await runStudy(page);
  expect(body.runs).toHaveLength(4);

  const stopped = body.runs.filter((r) => r.stop_reason !== null);
  expect(stopped.length, "this request must really stop").toBeGreaterThanOrEqual(1);
  expect(run(body, "rk4", 40).stop_reason).not.toBeNull();
  for (const r of stopped) {
    // Invariant: a run kept the orbit ends 0..orbits_completed, and fewer than the 20 orbits.
    expect(r.orbits_completed).toBeLessThan(20);
    expect(r.orbit_ends.orbit).toHaveLength(r.orbits_completed + 1);
    const text = region(page, "Results").getByTestId(`stop-${r.method}-${r.steps_per_orbit}`);
    await expect(text).toHaveText(
      `stopped: ${r.stop_reason!.replaceAll("_", " ")} after orbit ${r.orbits_completed}`,
    );
  }
  // A run that finished shows no stop text.
  for (const r of body.runs.filter((x) => x.stop_reason === null)) {
    await expect(page.getByTestId(`stop-${r.method}-${r.steps_per_orbit}`)).toHaveCount(0);
  }
});

test("the CSV download holds one node-summary row per run, equal to the response", async ({
  page,
}) => {
  await page.goto("/physics/orbits/integrators", { waitUntil: "networkidle" });
  await page.getByLabel(/^Steps per orbit/).fill("50, 200");
  await page.getByLabel(/^Orbits/).fill("5");
  const body = await runStudy(page);
  expect(body.runs).toHaveLength(8); // 4 methods x 2 step counts

  const download = page.waitForEvent("download");
  await region(page, "Results")
    .getByRole("button", { name: /node summar/i })
    .click();
  const csv = await download;
  expect(csv.suggestedFilename()).toMatch(
    /^physics\.orbits\.integrators_[0-9a-f]{8}_node_summar[a-z_]*\.csv$/,
  );
  const lines = (await readFile((await csv.path())!, "utf8")).trim().split(/\r?\n/);
  expect(lines).toHaveLength(9); // the header and eight runs
  const header = lines[0]!.split(",");
  const col = (prefix: string) => {
    const i = header.findIndex((h) => h.startsWith(prefix));
    expect(i, `column ${prefix}`).toBeGreaterThanOrEqual(0);
    return i;
  };
  const method = col("method"),
    steps = col("steps_per_orbit"),
    done = col("orbits_completed"),
    energy = col("max_abs_energy_error");
  const rows = lines.slice(1).map((l) => l.split(","));
  // Methods outer, steps inner, as the response lists them; values copied at full precision
  // (a double written by JavaScript parses back to the same double: equality is exact).
  body.runs.forEach((r, i) => {
    expect(rows[i]![method]).toBe(r.method);
    expect(Number(rows[i]![steps])).toBe(r.steps_per_orbit);
    expect(Number(rows[i]![done])).toBe(r.orbits_completed);
    expect(Number(rows[i]![energy])).toBe(r.max_abs_energy_error);
  });
  // The step counts typed on the page are the ones in the file.
  expect(new Set(rows.map((r) => Number(r[steps])))).toEqual(new Set([50, 200]));
});

test("a saved run reopens from the experiment log with its inputs and its result", async ({
  page,
}) => {
  await page.goto("/physics/orbits/integrators");
  // Values no other test uses, a bound orbit (e = 0.36, as in the 4.3 reopen test):
  // mu = G (7.1e24 + 3.3e22) = 4.76e14, r0 = 3.86e8 m, v0^2 = 8.07e5 gives energy -8.3e5 J/kg < 0.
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
    ["#field-orbits", "5", "5"],
  ];
  for (const [sel, typed] of inputs) await page.locator(sel).fill(typed);
  await page.getByLabel(/^Steps per orbit/).fill("37, 90");
  await page.getByRole("checkbox", { name: /^Euler/ }).uncheck();
  await page.getByRole("checkbox", { name: /^Symplectic Euler/ }).uncheck();
  await page.getByRole("button", { name: "Run study" }).click();
  const runId = await shownRunId(page);

  await page.getByRole("link", { name: "Experiments" }).click();
  await page.getByRole("button", { name: "Physics" }).click();
  const row = logRow(page, runId);
  await expect(row).toContainText("Orbit integrators");
  await row.getByRole("link", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`/physics/orbits/integrators\\?run=${runId}`));
  await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  for (const [sel, , shown] of inputs) await expect(page.locator(sel)).toHaveValue(shown);
  await expect(page.getByLabel(/^Steps per orbit/)).toHaveValue(/^\s*37\D+90\s*$/);
  await expect(page.getByRole("checkbox", { name: /^Euler/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^RK4/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^Symplectic Euler/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^Velocity Verlet/ })).toBeChecked();
  // Its result is back too, with nothing pressed.
  expect(await shownRunId(page)).toBe(runId);
  await expect(page.getByTestId("growth-rk4-37")).toBeVisible();
});
