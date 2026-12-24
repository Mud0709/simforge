import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { OrbitIntegratorPreset, OrbitIntegratorResponse } from "@/lib/api/client";
import { IntegratorOrbitsLab } from "./IntegratorOrbitsLab";
import { STALE_INPUTS_NOTE } from "./Workspace";

/*
 * Contract for the builder (roadmap 4.4, slice 3; plan D6, D7, D11). Red until implemented.
 *
 * Component `IntegratorOrbitsLab` (named export of ./IntegratorOrbitsLab.tsx, no props), shown by
 * /physics/orbits/integrators. Inside the shared Workspace: regions "Parameters",
 * "Visualisation", "Results", "Assumptions", "Validation".
 *
 * Parameters (labels as OrbitsLab, defaults from the contract): "Mass m₁", "Mass m₂",
 * "Relative position x₀", "Relative position y₀", "Relative velocity, x",
 * "Relative velocity, y", "Orbits" (20); a textarea labelled "Steps per orbit" whose default
 * text is the backend's default list 100, 1000 (ASSUMED: the server's default_factory); one
 * checkbox per method named /^Euler/, /^RK4/, /^Symplectic Euler/, /^Velocity Verlet/ (all four
 * checked); the button "Run study" (POST /api/v1/physics/orbits/integrators/simulate with the
 * nine request fields). Preset buttons from GET .../presets, named like OrbitsLab's
 * (id with "_" as " "): a preset loads its orbit fields and shows its note and sends nothing.
 * Client refusals (no API call): a bad steps list (message names "duplicate" for a duplicate),
 * "Select at least one method". A server 422 shows its detail in role="alert".
 *
 * Visualisation: four PlotlyChart charts, `title` = aria-label: "Largest energy error against
 * orbit" (layout.yaxis.type "log"), "Angular-momentum error against orbit", "Phase error against
 * orbit", "Last orbit against the exact ellipse". Each has, per run with data, a trace named by
 * the method name first (e.g. "Euler, 100 steps/orbit").
 * The energy chart draws the response's energy_envelope (4.4 review fix: a symplectic method's
 * error swings within each orbit, so orbit-end values alone hide its band): x = bin end t_end /
 * period (orbits), y = max(|lo|, |hi|) of the bin, zero values left out. The angular-momentum
 * and phase charts draw x = orbit number, y = the error at that orbit end. The last chart has a trace per run with
 * a path and one for the exact ellipse (same number of points as response.exact_path, x scaled
 * by one common factor if the chart uses km or au).
 *
 * Results: a table with one row per run, data-testid `growth-<method>-<steps_per_orbit>`, its
 * cells listing the fitted slope of each quantity; every slope that was fitted is labelled
 * "observed (fitted)", a null slope is not labelled so. For a run with stop_reason a text
 * element data-testid `stop-<method>-<steps_per_orbit>` reads
 * "stopped: <reason with _ as space> after orbit <orbits_completed>" (none for other runs).
 * One CSV button whose name matches /node summar/i inside the group "Download as CSV".
 * Validation: <ChecksTable/> rows `check-<id>`. Assumptions: the response's assumptions.
 * ?run=<id> restores the stored inputs (including the steps list and the methods).
 */

type Trace = { name?: string; x?: number[]; y?: number[] };
type Chart = { data: Trace[]; layout: { yaxis?: { type?: string } } };
const charts = new Map<string, Chart>();
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({
    title,
    data,
    layout,
  }: {
    title: string;
    data: Trace[];
    layout: Chart["layout"];
  }) => {
    charts.set(title, { data, layout });
    return <div role="img" aria-label={title} />;
  },
}));

const ENERGY = "Largest energy error against orbit";
const LMOM = "Angular-momentum error against orbit";
const PHASE = "Phase error against orbit";
const LAST = "Last orbit against the exact ellipse";
const METHODS = ["euler", "rk4", "symplectic_euler", "velocity_verlet"] as const;
type Method = (typeof METHODS)[number];

// ---------------------------------------------------------------------------------------------
// A hand-made response (a shape fixture, not model output). Two step counts, 100 and 40; all
// runs have 20 orbit ends (k = 0..20) except the two stopped ones:
//   rk4@40 stopped "escape" after orbit 4 (orbit ends 0..4);
//   euler@40 stopped "close_encounter" after orbit 3 (orbit ends 0..3).
// Energy errors, by hand: euler@100 is 0.03 k (grows 20-fold from k = 1 to k = 20); rk4@100 is
// -1e-6 k (negative, so a log axis needs its absolute value 2e-5 at k = 20); verlet@100 is the
// constant -1e-7 (flat); symplectic Euler@100 is 4e-5 k. The envelope has one bin per orbit,
// bin k spanning (k-1)T..kT, lo = min(0, f(k)), hi = max(0, f(k)), except Verlet, whose band
// swings to +5e-7 inside every orbit (hi = 5e-7) while its orbit-end value is -1e-7.
const ORBITS = 20;
const ramp = (n: number, f: (k: number) => number) =>
  Array.from({ length: n + 1 }, (_, k) => (k === 0 ? 0 : f(k)));
const KS = (n: number) => Array.from({ length: n + 1 }, (_, k) => k);

const ENERGY_FN: Record<Method, (k: number) => number> = {
  euler: (k) => 0.03 * k,
  rk4: (k) => -1e-6 * k,
  symplectic_euler: (k) => 4e-5 * k,
  velocity_verlet: () => -1e-7,
};
const SLOPES: Record<string, number> = {
  position: 1.65,
  energy: 1.23,
  angular_momentum: 0.45,
  lrl: 0.87,
};
const growth = (nullSlopes: boolean) =>
  Object.entries(SLOPES).map(([quantity, slope]) => ({
    quantity,
    slope: nullSlopes ? null : slope,
    r_squared: nullSlopes ? null : 0.99,
    n_points: nullSlopes ? 2 : 20,
    label: "observed (fitted)",
  }));

function makeRun(method: Method, n: number, stop: { reason: string; done: number } | null = null) {
  const done = stop ? stop.done : ORBITS;
  const k = done;
  return {
    method,
    steps_per_orbit: n,
    h: 3.15e7 / n,
    n_steps: ORBITS * n,
    n_completed: done * n,
    stop_reason: stop ? stop.reason : null,
    orbits_completed: done,
    max_position_error: 1e6,
    max_abs_energy_error: 0.5,
    max_abs_angular_momentum_error: 0.25,
    max_lrl_error: 0.125,
    orbit_ends: {
      orbit: KS(k),
      t: KS(k).map((i) => i * 3.15e7),
      position_error: ramp(k, (i) => 1e6 * i),
      along_track_error: ramp(k, (i) => 1e6 * i),
      radial_error: ramp(k, () => 10),
      phase_error: ramp(k, (i) => 0.01 * i),
      energy_error: ramp(k, ENERGY_FN[method]),
      angular_momentum_error: ramp(k, (i) => 2e-3 * i),
      lrl_error: ramp(k, (i) => 3e-4 * i),
    },
    energy_envelope: {
      t_start: KS(k)
        .slice(1)
        .map((i) => (i - 1) * 3.15e7),
      t_end: KS(k)
        .slice(1)
        .map((i) => i * 3.15e7),
      lo: KS(k)
        .slice(1)
        .map((i) => Math.min(0, ENERGY_FN[method](i))),
      hi: KS(k)
        .slice(1)
        .map((i) => (method === "velocity_verlet" ? 5e-7 : Math.max(0, ENERGY_FN[method](i)))),
    },
    planet: { x: [1.5e11, 0, 1.5e11], y: [0, 1.5e11, 0] },
    last_orbit_path: { x: [1e11, 0, -1e11], y: [0, 1e11, 0] },
    growth: growth(stop !== null && stop.reason === "close_encounter"),
  };
}

const RUNS = METHODS.flatMap((m) => [
  makeRun(m, 100),
  m === "rk4"
    ? makeRun(m, 40, { reason: "escape", done: 4 })
    : m === "euler"
      ? makeRun(m, 40, { reason: "close_encounter", done: 3 })
      : makeRun(m, 40),
]);

const SAMPLE = {
  model: {
    id: "physics.orbits.integrators",
    version: "1.0.0",
    name: "Long-run integrators",
    description: "",
  },
  m1: 1.988409870698051e30,
  m2: 5.9722e24,
  x0: 147099733358.89624,
  y0: 0,
  vx0: 0,
  vy0: 30286.35009294769,
  orbits: ORBITS,
  steps_per_orbit: [100, 40],
  methods: [...METHODS],
  units: {},
  assumptions: [{ id: "kepler_problem", statement: "Two point masses under Newtonian gravity." }],
  orbit: {
    mu: 1.3e20,
    a: 1.5e11,
    e: 0.0167,
    period: 3.15e7,
    energy: -4e8,
    h: 4.4e15,
    periapsis: 1.47e11,
    apoapsis: 1.52e11,
  },
  // Five points of a made-up path: x = 1..5 (in 1e11 m), used to test the chart's scale factor.
  frames: [0, 0.5, 1],
  exact_planet: { x: [1.5e11, 0, 1.5e11], y: [0, 1.5e11, 0] },
  exact_path: { x: [1e11, 2e11, 3e11, 4e11, 5e11], y: [0, 1e11, 0, -1e11, 0] },
  runs: RUNS,
  checks: [
    {
      id: "IC1",
      label: "Exact state at t = 0",
      value: 1e-16,
      threshold: 1e-10,
      passed: true,
      kind: "numerical_diagnostic",
      note: "IC1 note",
    },
    {
      id: "IC2_velocity_verlet_100",
      label: "L drift of velocity Verlet at 100 steps",
      value: 1e-14,
      threshold: 1e-12,
      passed: false,
      kind: "exact_identity",
      note: "IC2 note",
    },
    {
      id: "IC3",
      label: "Euler first step",
      value: null,
      threshold: null,
      passed: null,
      kind: "informational",
      note: "IC3 note",
    },
  ],
  metadata: {
    run_id: "orbit-int-run-1",
    created_at: "2026-01-01T00:00:00Z",
    input_hash: "d".repeat(64),
    simforge_version: "0.1.0",
    python_version: "3.12",
    numpy_version: "2",
    scipy_version: "1",
    platform: "test",
    elapsed_ms: 1,
    experiment_saved: true,
  },
} as unknown as OrbitIntegratorResponse;

// Real preset shape (backend integrator_schemas.py PRESETS, orbit fields only); hand-picked
// round numbers.
const PRESETS: OrbitIntegratorPreset[] = [
  {
    id: "earth_sun",
    note: "The Earth around the Sun: nearly circular, the easy case.",
    request: { m1: 1.9884e30, m2: 5.9722e24, x0: 1.47e11, y0: 0, vx0: 0, vy0: 30286 },
  },
  {
    id: "eccentric_0_7",
    note: "A comet-like orbit: a fixed step is far too coarse at periapsis.",
    request: { m1: 2e30, m2: 6e24, x0: 4.5e10, y0: 0, vx0: 0, vy0: 55000 },
  },
];

type Api = {
  presets?: OrbitIntegratorPreset[];
  sim?: unknown;
  simStatus?: number;
  experiment?: unknown;
};
function mockApi({ presets = [], sim = SAMPLE, simStatus = 200, experiment }: Api = {}) {
  const json = (body: unknown, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string) => {
    const u = String(url);
    if (u.endsWith("/orbits/integrators/presets")) return json(presets);
    if (u.endsWith("/orbits/integrators/simulate")) return json(sim, simStatus);
    if (/\/experiments\/[^/?]+$/.test(u) && experiment !== undefined) return json(experiment);
    return json({ detail: `unexpected ${u}` }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const region = (name: string) => within(screen.getByRole("region", { name }));
const field = (label: RegExp) => screen.getByLabelText(label);
const bodyOf = (call: unknown[]) => ((call[1] ?? {}) as RequestInit).body as string;
const posts = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter((c) => String(c[0]).endsWith("/simulate"));

async function runStudy() {
  await userEvent.click(screen.getByRole("button", { name: "Run study" }));
  await screen.findByTestId("growth-euler-100");
}
/** Chooses the unit a box is shown in. */
const setUnit = (label: string, unit: string) =>
  userEvent.selectOptions(screen.getByLabelText(`Unit: ${label}`), unit);

async function setText(el: HTMLElement, text: string) {
  await userEvent.clear(el);
  await userEvent.type(el, text);
}
/** The traces of one chart that belong to this method (its id, then a non-word character or end). */
const tracesOf = (chart: string, method: string) =>
  charts
    .get(chart)!
    .data.filter((t) => new RegExp(`^${method.replace("_", " ")}(\\W|$)`, "i").test(t.name ?? ""));
/** The y value at orbit k on any of the method's traces (undefined if none has that point). */
const yAt = (chart: string, method: string, k: number) => {
  for (const t of tracesOf(chart, method)) {
    const i = (t.x ?? []).findIndex((x) => Math.abs(x - k) < 1e-9);
    if (i >= 0) return t.y![i];
  }
  return undefined;
};

afterEach(() => {
  vi.unstubAllGlobals();
  charts.clear();
  window.history.pushState({}, "", "/");
});

describe("IntegratorOrbitsLab: the form", () => {
  it("lays out the five workspace regions before any run", () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    for (const name of ["Parameters", "Visualisation", "Results", "Assumptions", "Validation"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
  });

  it("starts with the contract's defaults: the Earth around the Sun, 20 orbits, four methods", () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    // Defaults from OrbitIntegratorRequest in backend/.../orbits/integrator_schemas.py:50-72.
    expect(field(/^Mass m₁/)).toHaveValue("1");
    expect(field(/^Mass m₂/)).toHaveValue("1");
    expect(field(/^Relative position x₀/)).toHaveValue("0.983301");
    expect(field(/^Relative position y₀/)).toHaveValue("0");
    expect(field(/^Relative velocity, x/)).toHaveValue("0");
    expect(field(/^Relative velocity, y/)).toHaveValue("30.2864");
    expect(field(/^Orbits/)).toHaveValue("20");
    expect((field(/^Steps per orbit/) as HTMLTextAreaElement).value).toMatch(
      /^\s*100\s*,\s*1000\s*$/,
    );
    for (const m of [/^Euler/, /^RK4/, /^Symplectic Euler/, /^Velocity Verlet/]) {
      expect(screen.getByRole("checkbox", { name: m })).toBeChecked();
    }
  });

  it("blocks a mass below 1 kg and a fractional orbit count without calling the API", async () => {
    const fetchMock = mockApi();
    render(<IntegratorOrbitsLab />);
    await setText(field(/^Mass m₁/), "0");
    await setText(field(/^Orbits/), "2.5");
    await userEvent.click(screen.getByRole("button", { name: "Run study" }));
    expect(screen.getByText("Must be ≥ 1 kg")).toBeInTheDocument();
    expect(screen.getByText(/Must be a whole number/)).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("refuses duplicate steps and no methods without calling the API", async () => {
    const fetchMock = mockApi();
    render(<IntegratorOrbitsLab />);
    await setText(field(/^Steps per orbit/), "100, 100");
    for (const box of screen.getAllByRole("checkbox")) await userEvent.click(box);
    await userEvent.click(screen.getByRole("button", { name: "Run study" }));
    expect(screen.getByText(/duplicate/i)).toBeInTheDocument();
    expect(screen.getByText("Select at least one method")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("refuses a steps count below 8 without calling the API (the server's lower bound)", async () => {
    const fetchMock = mockApi();
    render(<IntegratorOrbitsLab />);
    await setText(field(/^Steps per orbit/), "7, 100");
    await userEvent.click(screen.getByRole("button", { name: "Run study" }));
    expect(posts(fetchMock)).toHaveLength(0);
  });
});

describe("IntegratorOrbitsLab: running", () => {
  it("submits the request built from the fields, methods in the contract's order", async () => {
    const fetchMock = mockApi();
    render(<IntegratorOrbitsLab />);
    await setUnit("Mass m₂", "kg");
    await setText(field(/^Mass m₂/), "2e30");
    await setText(field(/^Orbits/), "7");
    await setText(field(/^Steps per orbit/), "40, 100");
    await userEvent.click(screen.getByRole("checkbox", { name: /^Euler/ }));
    await runStudy();
    const calls = posts(fetchMock);
    expect(calls).toHaveLength(1);
    const call = calls[0]! as unknown[];
    expect(call[0]).toBe("/api/v1/physics/orbits/integrators/simulate");
    expect((call[1] as RequestInit).method).toBe("POST");
    expect(JSON.parse(bodyOf(call))).toMatchObject({
      m1: 1.988409870698051e30,
      m2: 2e30,
      x0: 147099733358.89624,
      y0: 0,
      vx0: 0,
      vy0: 30286.35009294769,
      orbits: 7,
      steps_per_orbit: [40, 100],
      methods: ["rk4", "symplectic_euler", "velocity_verlet"],
    });
  });

  it("shows the server's message when the request is refused", async () => {
    mockApi({ sim: { detail: "the orbit is not bound (energy 3e8 J/kg)" }, simStatus: 422 });
    render(<IntegratorOrbitsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run study" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/not bound/);
  });

  it("the stale note appears when a field is edited after a run, not before", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    expect(screen.queryByText(STALE_INPUTS_NOTE)).not.toBeInTheDocument();
    await setText(field(/^Orbits/), "30");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });
});

describe("IntegratorOrbitsLab: the charts (acceptance 1)", () => {
  it("names the four charts", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    for (const name of [ENERGY, LMOM, PHASE, LAST]) {
      expect(region("Visualisation").getByRole("img", { name })).toBeInTheDocument();
    }
  });

  it("draws the energy error on a log axis, one or more curves for each of the four methods", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    expect(charts.get(ENERGY)!.layout.yaxis?.type).toBe("log");
    for (const m of METHODS) expect(tracesOf(ENERGY, m).length).toBeGreaterThan(0);
    // Every plotted value is positive (a log axis cannot draw zero or a negative number).
    for (const t of charts.get(ENERGY)!.data) {
      for (const y of (t.y ?? []).filter((v) => v !== null && v !== undefined)) {
        expect(y).toBeGreaterThan(0);
      }
    }
  });

  it("Euler's curve grows and Verlet's stays flat, as the response's errors say", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    // euler@100 is 0.03 k: 20-fold growth from orbit 1 to orbit 20.
    expect(yAt(ENERGY, "euler", 1)).toBeCloseTo(0.03, 12);
    expect(yAt(ENERGY, "euler", 20)).toBeCloseTo(0.6, 12);
    // Velocity Verlet: the chart shows its band's top, 5e-7, not the orbit-end value 1e-7.
    expect(yAt(ENERGY, "velocity_verlet", 1)).toBeCloseTo(5e-7, 20);
    expect(yAt(ENERGY, "velocity_verlet", 20)).toBeCloseTo(5e-7, 20);
    // RK4 is negative in the response (-1e-6 k): the chart shows 2e-5 at orbit 20, not -2e-5.
    expect(yAt(ENERGY, "rk4", 20)).toBeCloseTo(2e-5, 15);
    expect(yAt(ENERGY, "symplectic_euler", 20)).toBeCloseTo(8e-4, 14);
  });

  it("shows every method's planet with the true one", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    for (const m of METHODS) expect(screen.getByTestId(`planet-${m}`)).toBeInTheDocument();
    expect(screen.getByTestId("planet-true")).toBeInTheDocument();
  });

  it("a stopped run's curve ends at the orbit it reached (rk4 at 40 steps: orbit 4)", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    const rk4Ends = tracesOf(ENERGY, "rk4").map((t) => Math.max(...(t.x ?? [0])));
    expect(rk4Ends.sort((a, b) => a - b)).toEqual([4, 20]);
  });

  it("draws the angular-momentum and phase errors at the orbit ends", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    // Fixture: angular_momentum_error 2e-3 k and phase_error 0.01 k, both positive.
    for (const m of METHODS) {
      expect(yAt(LMOM, m, 20)).toBeCloseTo(0.04, 12);
      expect(yAt(PHASE, m, 20)).toBeCloseTo(0.2, 12);
    }
  });

  it("the last-orbit chart has the exact ellipse (5 points) and the runs' paths (3 points)", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    const data = charts.get(LAST)!.data;
    const exact = data.filter((t) => (t.x ?? []).length === 5);
    expect(exact.length).toBeGreaterThanOrEqual(1);
    // x = 1, 2, 3, 4, 5 (times one unit factor): ratios to the first point are 1..5.
    const x = exact[0]!.x!;
    for (let i = 0; i < 5; i++) expect(x[i]! / x[0]!).toBeCloseTo(i + 1, 9);
    expect(data.filter((t) => (t.x ?? []).length === 3).length).toBeGreaterThanOrEqual(4);
  });
});

describe("IntegratorOrbitsLab: the fitted slopes (acceptance 2)", () => {
  it("has one row per run, each fitted slope labelled 'observed (fitted)'", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    for (const m of METHODS) {
      for (const n of [100, 40]) {
        expect(region("Results").getByTestId(`growth-${m}-${n}`)).toBeInTheDocument();
      }
    }
    // verlet@100 has four fitted slopes: 1.65, 1.23, 0.45, 0.87, each labelled.
    const row = region("Results").getByTestId("growth-velocity_verlet-100");
    for (const s of ["1.65", "1.23", "0.45", "0.87"]) expect(row).toHaveTextContent(s);
    expect(row.textContent!.match(/observed \(fitted\)/g)).toHaveLength(4);
  });

  it("an unfitted slope (null) is not labelled as a fit", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    // euler@40 stopped after orbit 3 and has null slopes in the fixture (fewer than 3 points).
    const row = region("Results").getByTestId("growth-euler-40");
    expect(row.textContent).not.toMatch(/observed \(fitted\)/);
    expect(row.textContent).not.toMatch(/1\.65|1\.23/);
  });

  it("never claims a theorem: the page does not say 'proved' about the slopes", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    expect(region("Results").queryByText(/\bproved\b/i)).not.toBeInTheDocument();
  });
});

describe("IntegratorOrbitsLab: stopped runs (acceptance 3)", () => {
  it("shows each stop reason and the orbit reached, and nothing for runs that finished", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    expect(screen.getByTestId("stop-euler-40")).toHaveTextContent(
      "stopped: close encounter after orbit 3",
    );
    expect(screen.getByTestId("stop-rk4-40")).toHaveTextContent("stopped: escape after orbit 4");
    for (const id of [
      "stop-euler-100",
      "stop-rk4-100",
      "stop-symplectic_euler-100",
      "stop-symplectic_euler-40",
      "stop-velocity_verlet-100",
      "stop-velocity_verlet-40",
    ]) {
      expect(screen.queryByTestId(id)).not.toBeInTheDocument();
    }
  });
});

describe("IntegratorOrbitsLab: validation, assumptions and downloads", () => {
  it("shows the checks with their verdicts, and the assumptions", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    expect(region("Validation").getByTestId("check-IC1")).toHaveTextContent("Pass");
    expect(region("Validation").getByTestId("check-IC2_velocity_verlet_100")).toHaveTextContent(
      "Fail",
    );
    expect(region("Validation").getByTestId("check-IC3")).toHaveTextContent("Info");
    expect(region("Assumptions").getByText(/Two point masses/)).toBeInTheDocument();
  });

  it("offers the node summaries as a CSV download", async () => {
    mockApi();
    render(<IntegratorOrbitsLab />);
    await runStudy();
    const group = within(screen.getByRole("group", { name: "Download as CSV" }));
    expect(group.getByRole("button", { name: /node summar/i })).toBeInTheDocument();
  });
});

describe("IntegratorOrbitsLab: the presets", () => {
  it("shows one button per preset the server lists", async () => {
    mockApi({ presets: PRESETS });
    render(<IntegratorOrbitsLab />);
    expect(await screen.findByRole("button", { name: "Earth and Sun" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "eccentric (e = 0.7)" })).toBeInTheDocument();
  });

  it("a preset loads its orbit fields and note, keeps the steps, and sends nothing", async () => {
    const fetchMock = mockApi({ presets: PRESETS });
    render(<IntegratorOrbitsLab />);
    await setText(field(/^Steps per orbit/), "30, 60");
    await userEvent.click(await screen.findByRole("button", { name: "eccentric (e = 0.7)" }));
    expect(field(/^Mass m₁/)).toHaveValue("1.00583");
    expect(field(/^Relative position x₀/)).toHaveValue("0.300806");
    expect(field(/^Relative velocity, y/)).toHaveValue("55");
    expect(screen.getByText(PRESETS[1]!.note)).toBeInTheDocument();
    expect((field(/^Steps per orbit/) as HTMLTextAreaElement).value).toMatch(/30\D+60/);
    expect(posts(fetchMock)).toHaveLength(0);
  });
});

describe("IntegratorOrbitsLab: reopening a saved run with ?run= (acceptance 4)", () => {
  const record = (model_id: string, inputs: unknown) => ({
    run_id: "0123456789abcdef",
    model_id,
    model_version: "1.0.0",
    created_at: "2026-10-23T10:00:00+00:00",
    input_hash: "a".repeat(64),
    inputs,
    summary: {},
    environment: {},
    record_version: 2,
    output_digest: "b".repeat(64),
    replay_of: null,
    lab: "physics",
    headline: "h",
  });
  const open = () =>
    window.history.pushState({}, "", "/physics/orbits/integrators?run=0123456789abcdef");

  it("restores the stored inputs, steps and methods, runs nothing, and Run sends exactly them", async () => {
    // Values no preset uses.
    const inputs = {
      m1: 3e30,
      m2: 4e29,
      x0: 2.5e11,
      y0: 1e10,
      vx0: -100,
      vy0: 2.2e4,
      orbits: 7,
      steps_per_orbit: [12, 34, 56],
      methods: ["rk4", "velocity_verlet"],
    };
    const fetchMock = mockApi({ experiment: record("physics.orbits.integrators", inputs) });
    open();
    render(<IntegratorOrbitsLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    expect(field(/^Mass m₁/)).toHaveValue("1.50874");
    expect(field(/^Mass m₂/)).toHaveValue("0.201166");
    expect(field(/^Relative position x₀/)).toHaveValue("1.67115");
    expect(field(/^Relative position y₀/)).toHaveValue("0.0668459");
    expect(field(/^Relative velocity, x/)).toHaveValue("-0.1");
    expect(field(/^Relative velocity, y/)).toHaveValue("22");
    expect(field(/^Orbits/)).toHaveValue("7");
    expect((field(/^Steps per orbit/) as HTMLTextAreaElement).value).toMatch(/12\D+34\D+56/);
    expect(screen.getByRole("checkbox", { name: /^Euler/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /^RK4/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /^Symplectic Euler/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /^Velocity Verlet/ })).toBeChecked();
    expect(posts(fetchMock)).toHaveLength(0);
    await runStudy();
    expect(JSON.parse(bodyOf(posts(fetchMock)[0]!))).toMatchObject(inputs);
  });

  it("a run of another model is refused with a message", async () => {
    mockApi({ experiment: record("physics.orbits.two_body", {}) });
    open();
    render(<IntegratorOrbitsLab />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/can't open here/);
  });
});
