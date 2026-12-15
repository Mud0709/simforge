import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { OscillatorResponse } from "@/lib/api/client";
import { OscillatorLab } from "./OscillatorLab";

// Plotly needs a real browser; the E2E test draws the charts. Here each chart's traces are
// recorded by title, so a test can read what would be drawn.
type Trace = {
  name?: string;
  x?: number[];
  y?: number[];
  mode?: string;
  line?: { dash?: string };
};
const charts = new Map<string, Trace[]>();
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, data }: { title: string; data: Trace[] }) => {
    charts.set(title, data);
    return <div role="img" aria-label={title} />;
  },
}));

const DISPLACEMENT = "Displacement against time";
const ENERGY = "Energy against time";
const RESONANCE = "Resonance: steady-state amplitude and phase against drive frequency";

// Small hand-made responses: only the shape matters here, not the physics. Every number is
// worked by hand from the inputs (w0 = sqrt(k/m), gamma = b/2m, zeta = b/(2 sqrt(mk)),
// Q = sqrt(mk)/b, wd = sqrt(w0^2 - gamma^2), T_d = 2 pi/wd, A = (F0/m)/(2 gamma w) at w = w0),
// none is produced by the code under test.
const check = (id: string, label: string, value: number, threshold: number | null) => ({
  id,
  label,
  value,
  threshold,
  passed: threshold === null ? null : value <= threshold,
  kind: threshold === null ? "informational" : "numerical_diagnostic",
  note: `${label} note`,
});
const UNITS = { t: "s", x: "m", v: "m/s", energy: "J" };
const SOLVER = { method: "DOP853", rtol: 1e-10, atol: 1e-10 };
const PARAMS = {
  mass: 1,
  spring_constant: 25,
  damping_coefficient: 0.5,
  drive_amplitude: 0,
  drive_angular_frequency: 5,
  initial_displacement: 0.1,
  initial_velocity: 0,
  duration: 20,
};
const series = (envelope: number[] | null) => ({
  t: [0, 10, 20],
  x: [0.1, -0.05, 0.02],
  v: [0, 0.3, -0.2],
  x_exact: [0.1, -0.05, 0.02],
  v_exact: [0, 0.3, -0.2],
  envelope,
  kinetic_energy: [0, 0.045, 0.02],
  potential_energy: [0.125, 0.03125, 0.005],
  damping_work: [0, 0.05, 0.1],
  drive_work: [0, 0, 0],
});
const BASE = {
  model: {
    id: "physics.oscillator",
    version: "1.0.0",
    name: "Harmonic oscillator (simple, damped, driven)",
    description: "",
  },
  parameters: PARAMS,
  solver: SOLVER,
  units: UNITS,
  assumptions: [{ id: "linear_damping", statement: "Damping is linear, F = -b v." }],
  derived: {
    natural_angular_frequency: 5,
    damping_rate: 0.25,
    damping_ratio: 0.05,
    quality_factor: 10,
    regime: "underdamped",
    damped_angular_frequency: 4.99375,
    overdamped_rate: null,
    damped_period: 1.2582,
    scale: 0.1,
  },
  steady_state: null,
  numerical: {
    final_displacement: 0.02,
    final_velocity: -0.2,
    n_steps: 120,
    n_rhs_evaluations: 1600,
    method: "DOP853",
    rtol: 1e-10,
    atol: 1e-10,
  },
  diagnostics: {
    max_displacement_error: 2e-11,
    max_velocity_error: 3e-11,
    max_energy_balance_residual: 4e-12,
    free_decay_period_residual: 5e-12,
    free_decay_ratio_residual: 6e-12,
    remaining_transient: null,
    cycles: 3.18,
    stiffness_number: 100,
  },
  checks: [
    check("displacement_error", "Displacement vs the exact solution", 2e-11, 1e-6),
    check("energy_balance", "Energy balance KE + PE + W_damp - W_drive = E0", 4e-12, 1e-6),
    check("cost", "Solver cost", 1600, null),
  ],
  series: series([0.1, 0.0082, 0.00067]),
  resonance: null,
  method_note: "numerical: adaptive Runge-Kutta solve of the scaled equation",
  metadata: {
    run_id: "osc-run-1",
    created_at: "2026-01-01T00:00:00Z",
    input_hash: "e".repeat(64),
    simforge_version: "0.1.0",
    python_version: "3.12",
    numpy_version: "2",
    scipy_version: "1",
    platform: "test",
    elapsed_ms: 3,
    experiment_saved: true,
  },
};
/** Damped, undriven: the page's default run (D12: steady_state and resonance are null). */
const DAMPED = BASE as unknown as OscillatorResponse;

/** Driven at w0 with b = 0.5, F0 = 2: A = 2/(2 x 0.25 x 5) = 0.8 m, delta = pi/2. */
const DRIVEN = {
  ...BASE,
  parameters: { ...PARAMS, drive_amplitude: 2 },
  steady_state: {
    amplitude: 0.8,
    phase_lag: 1.5708,
    peak_angular_frequency: 4.98749,
    peak_amplitude: 0.801,
  },
  diagnostics: { ...BASE.diagnostics, remaining_transient: 0.0123 },
  series: { ...series([0.1, 0.0082, 0.00067]), drive_work: [0, 0.4, 0.9] },
  resonance: {
    angular_frequency: [0, 5, 15],
    amplitude: [0.0032, 0.8, 0.0042],
    phase_lag: [0, 1.5708, 3.1],
  },
  checks: [...BASE.checks, check("steady_state_reached", "Steady state reached", 0.0123, null)],
  metadata: { ...BASE.metadata, run_id: "osc-run-2" },
} as unknown as OscillatorResponse;

/** Simple harmonic motion: b = 0, F0 = 0. Q, the envelope and the steady state do not exist. */
const SIMPLE = {
  ...BASE,
  parameters: { ...PARAMS, damping_coefficient: 0 },
  derived: {
    ...BASE.derived,
    damping_rate: 0,
    damping_ratio: 0,
    quality_factor: null,
    regime: "undamped",
    damped_angular_frequency: 5,
    damped_period: 1.2566,
  },
  diagnostics: { ...BASE.diagnostics, remaining_transient: null },
  series: series(null),
  metadata: { ...BASE.metadata, run_id: "osc-run-3" },
} as unknown as OscillatorResponse;

/** b = 12 (m = 1, k = 25): gamma = 6, zeta = 1.2, Q = 5/12, beta = sqrt(36 - 25) = 3.3166. */
const OVERDAMPED = {
  ...BASE,
  parameters: { ...PARAMS, damping_coefficient: 12 },
  solver: { method: "Radau", rtol: 1e-10, atol: 1e-10 },
  derived: {
    natural_angular_frequency: 5,
    damping_rate: 6,
    damping_ratio: 1.2,
    quality_factor: 0.41667,
    regime: "overdamped",
    damped_angular_frequency: null,
    overdamped_rate: 3.3166,
    damped_period: null,
    scale: 0.1,
  },
  diagnostics: {
    ...BASE.diagnostics,
    free_decay_period_residual: null,
    free_decay_ratio_residual: null,
  },
  series: series(null),
  metadata: { ...BASE.metadata, run_id: "osc-run-4" },
} as unknown as OscillatorResponse;

// Roadmap 2.5, slice 5 (plan D13): the simulated resonance curve is a second, self-contained
// panel on this page (see ResonanceSweepPanel.test.tsx for its own behaviour). It sits beside the
// Workspace, not inside it, has its own inputs and result, and is reopened from the log with
// ?run=<id> like the simulation is. Fixtures are hand-made (defaults: w0 = sqrt(25/1) = 5 rad/s,
// gamma = 1/2 = 0.5 1/s, w_r = sqrt(25 - 2 x 0.25) = 4.94975 rad/s).
const SWEEP_ID = "physics.oscillator.resonance_sweep";
const SWEEP = {
  model: { id: SWEEP_ID, version: "1.0.0", name: "Simulated resonance curve", description: "" },
  parameters: {
    mass: 1,
    spring_constant: 25,
    damping_coefficient: 1,
    drive_amplitude: 1,
    omega_min: 0.5,
    omega_max: 15,
    settle_tolerance: 1e-6,
  },
  solver: SOLVER,
  units: { angular_frequency: "rad/s", amplitude: "m", phase_lag: "rad" },
  assumptions: [],
  angular_frequencies: [0.5, 5, 15],
  amplitudes: [0.040396, 0.2, 0.004986],
  exact_amplitudes: [0.040396, 0.2, 0.004986],
  phase_lags: [0.020201, 1.570796, 3.066743],
  exact_phase_lags: [0.020201, 1.570796, 3.066743],
  settle_times: [12.566, 25.133, 37.699],
  amplitude_bounds: [1e-7, 1e-7, 1e-7],
  resonance: {
    angular_frequency: [0, 5, 15],
    amplitude: [0.04, 0.2, 0.004986],
    phase_lag: [0, 1.570796, 3.066743],
  },
  grid_step_over_gamma: 14.5,
  n_rhs_evaluations: 4321,
  peak: {
    angular_frequency: 4.9497,
    amplitude: 0.201,
    amplitude_bound: 2e-7,
    uncertainty: 0.0016,
    uncertainty_note: "Estimate, not a bound.",
    exact_angular_frequency: 4.949747,
    exact_amplitude: 0.2010076,
  },
  checks: [check("lock_in_amplitude", "Lock-in amplitude vs the exact A(w)", 3e-9, 1e-7)],
  metadata: { ...BASE.metadata, run_id: "osc-sweep-1" },
};

const sweepPanel = () => within(screen.getByRole("region", { name: "Simulated resonance curve" }));

const stored = (model_id: string, inputs: unknown) => ({
  run_id: "0123456789abcdef",
  model_id,
  model_version: "1.0.0",
  created_at: "2026-11-20T10:00:00+00:00",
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

type SimBody = { save_experiment: boolean; parameters: Record<string, number>; solver: object };
type Api = {
  /** Reply to a simulate request; the default echoes DAMPED with the request's saved flag. */
  simulate?: (body: SimBody, n: number) => OscillatorResponse;
  /** Make every simulate request fail with this status and body. */
  fail?: { status: number; body: unknown };
  /** What GET /experiments/<id> returns. */
  stored?: unknown;
};

/** The same response with `experiment_saved` set, as the backend does for save_experiment. */
function withSaved(r: OscillatorResponse, saved: boolean): OscillatorResponse {
  return { ...r, metadata: { ...r.metadata, experiment_saved: saved } } as OscillatorResponse;
}

/**
 * Stubs the whole API by URL and records every call as "METHOD url" with its JSON body. The
 * default simulate reply echoes the request's `save_experiment` into `experiment_saved`.
 */
function stubApi(api: Api = {}) {
  const calls: { call: string; body: any }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  let simulations = 0;
  const json = (body: unknown, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ call: `${init?.method ?? "GET"} ${url}`, body });
    if (/\/experiments\/[^/?]+$/.test(url)) return json(api.stored);
    if (url.endsWith("/resonance-sweep")) return json(SWEEP);
    if (api.fail) return json(api.fail.body, api.fail.status);
    const reply = api.simulate ? api.simulate(body, simulations) : DAMPED;
    simulations += 1;
    return json(withSaved(reply, body.save_experiment === true));
  });
  vi.stubGlobal("fetch", fetchMock);
  const simulateCalls = () => calls.filter((c) => c.call.endsWith("/physics/oscillator/simulate"));
  return { calls, fetchMock, simulateCalls };
}

const region = (name: string) => within(screen.getByRole("region", { name }));
const form = () => within(screen.getByRole("form", { name: "Simulation inputs" }));
const box = (label: RegExp) => screen.getByRole("textbox", { name: label });
const slider = (label: RegExp) => screen.getByRole("slider", { name: label });
const statusLine = () => document.querySelector(".tb-status") as HTMLElement;

/** Renders the page and waits for the run it starts on its own to show. */
async function renderLab(api: Api = {}) {
  const stub = stubApi(api);
  render(<OscillatorLab />);
  await screen.findByTestId("result-sentence");
  return stub;
}

/** The value shown beside a Results label (the label is a <dt>, its value the next <dd>). */
const valueOf = (label: string) => region("Results").getByText(label).nextSibling;

beforeEach(() => {
  stubApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
  charts.clear();
  window.history.pushState({}, "", "/");
});

describe("OscillatorLab: the page and its inputs", () => {
  it("has no Parameters region and no Run simulation button; it has the textbook regions", async () => {
    await renderLab();
    expect(screen.queryByRole("region", { name: "Parameters" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Run simulation" })).toBeNull();
    for (const name of ["Visualisation", "Validation", "Results", "Assumptions"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { name: "Comparing two runs" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run with these numbers" })).toBeInTheDocument();
  });

  it("builds the exact-number boxes from the schema, with units and the backend's defaults", async () => {
    await renderLab();
    // Defaults typed from OscillatorParameters in
    // backend/src/simforge/physics/oscillator/schemas.py:45-70 and SolverSettings.
    const expected: [RegExp, string, string][] = [
      [/^Mass/, "kg", "1"],
      [/^Spring constant/, "N/m", "25"],
      [/^Damping coefficient/, "kg/s", "0.5"],
      [/^Drive amplitude/, "N", "0"],
      [/^Drive angular frequency/, "rad/s", "5"],
      [/^Initial displacement/, "m", "0.1"],
      [/^Initial velocity/, "m/s", "0"],
      [/^Duration/, "s", "20"],
      [/^Relative tolerance/, "", "1e-10"],
      [/^Absolute tolerance/, "", "1e-10"],
    ];
    for (const [label, unit, value] of expected) {
      const input = form().getByRole("textbox", { name: label });
      expect(input).toHaveValue(value);
      const labelEl = document.querySelector(`label[for="${input.id}"]`);
      if (unit) expect(labelEl).toHaveTextContent(`(${unit})`);
      else expect(labelEl).not.toHaveTextContent("(");
    }
    expect(form().getByLabelText("Method")).toHaveValue("DOP853");
  });

  it("shows the six physical inputs as sliders in the prose, with their units spelled out", async () => {
    await renderLab();
    const expected: [RegExp, string][] = [
      [/^Mass/, "1 kilograms"],
      [/^Spring constant/, "25 newtons per metre"],
      [/^Initial displacement/, "0.1 metres"],
      [/^Damping coefficient/, "0.5 kilograms per second"],
      [/^Drive amplitude/, "0 newtons"],
      [/^Drive angular frequency/, "5 radians per second"],
    ];
    for (const [label, text] of expected) {
      expect(slider(label)).toHaveAttribute("aria-valuetext", text);
    }
  });

  it("keeps the sliders and the exact boxes showing the same value", async () => {
    await renderLab();
    await userEvent.clear(box(/^Mass/));
    await userEvent.type(box(/^Mass/), "2.5");
    expect(slider(/^Mass/)).toHaveAttribute("aria-valuetext", "2.5 kilograms");
  });
});

describe("OscillatorLab: running on its own", () => {
  it("runs the default inputs once on mount, unsaved", async () => {
    const { simulateCalls } = await renderLab();
    expect(simulateCalls()).toHaveLength(1);
    const call = simulateCalls()[0]!;
    expect(call.call).toBe("POST /api/v1/physics/oscillator/simulate");
    expect(call.body.save_experiment).toBe(false);
    expect(call.body.parameters).toEqual(PARAMS);
    expect(call.body.solver).toEqual(SOLVER);
  });

  it("with ?run=<id> never runs the defaults, only the reopened run's inputs, unsaved", async () => {
    window.history.pushState({}, "", "/physics/oscillator?run=0123456789abcdef");
    const { simulateCalls } = await renderLab({
      stored: stored("physics.oscillator", {
        parameters: { ...PARAMS, mass: 2.5, spring_constant: 40 },
        solver: SOLVER,
        n_samples: 400,
      }),
    });
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    await act(() => new Promise((r) => setTimeout(r, 20))); // room for any stray default run
    expect(simulateCalls()).toHaveLength(1);
    const body = simulateCalls()[0]!.body;
    expect(body.save_experiment).toBe(false);
    expect(body.parameters.mass).toBe(2.5);
    expect(body.parameters.spring_constant).toBe(40);
    expect(box(/^Mass/)).toHaveValue("2.5");
    expect(box(/^Spring constant/)).toHaveValue("40");
  });

  it("shows the run in the status line: a long id for screen readers, a short one for the eye", async () => {
    const id = "a1b2c3d4-0000-4000-8000-000000000001";
    await renderLab({
      simulate: () =>
        ({ ...DAMPED, metadata: { ...DAMPED.metadata, run_id: id } }) as OscillatorResponse,
    });
    const status = screen.getAllByRole("status")[0]!;
    expect(status).toBe(statusLine());
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent(`Showing run ${id}.`);
    expect(status).toHaveTextContent("Not saved yet.");
  });

  it("explains the empty figures before the first run is back, with no player yet", () => {
    render(<OscillatorLab />);
    expect(screen.getByText(/figures appear here once the first run/i)).toBeInTheDocument();
    expect(region("Visualisation").queryByRole("button", { name: "Play" })).toBeNull();
  });

  it("shows the server's reason when it refuses a run (422), and no results", async () => {
    stubApi({
      // FastAPI's 422 body for a combined rule: loc is ["body", "parameters"].
      fail: {
        status: 422,
        body: {
          detail: [
            {
              loc: ["body", "parameters"],
              msg:
                "Value error, the drive frequency w = 700 rad/s is above 100 w0 = 500 rad/s; " +
                "lower drive_angular_frequency",
            },
          ],
        },
      },
    });
    render(<OscillatorLab />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/the drive frequency w = 700 rad\/s is above 100 w0/);
    expect(alert).toHaveTextContent("lower drive_angular_frequency");
    expect(alert).not.toHaveTextContent("Value error");
    expect(region("Results").queryByText("Final displacement (numerical)")).not.toBeInTheDocument();
  });
});

describe("OscillatorLab: the presets", () => {
  it("has three link-style presets in the prose", async () => {
    await renderLab();
    for (const name of ["with no drag", "with light drag", "driven at its natural frequency"]) {
      expect(screen.getByRole("button", { name })).toHaveClass("link-button");
    }
  });

  it("'with no drag' fills b = 0 and F0 = 0 and runs unsaved with them", async () => {
    const { simulateCalls } = await renderLab();
    await userEvent.click(screen.getByRole("button", { name: "with no drag" }));
    expect(box(/^Damping coefficient/)).toHaveValue("0");
    expect(box(/^Drive amplitude/)).toHaveValue("0");
    // Something must move (the backend refuses x0 = v0 = F0 = 0).
    expect(box(/^Initial displacement/)).toHaveValue("0.1");
    await waitFor(() => expect(simulateCalls()).toHaveLength(2));
    const body = simulateCalls()[1]!.body;
    expect(body.save_experiment).toBe(false);
    expect(body.parameters.damping_coefficient).toBe(0);
    expect(body.parameters.drive_amplitude).toBe(0);
    expect(body.parameters.initial_displacement).toBe(0.1);
  });

  it("'with light drag' puts back the contract's defaults after another preset", async () => {
    const { simulateCalls } = await renderLab();
    await userEvent.click(screen.getByRole("button", { name: "driven at its natural frequency" }));
    await userEvent.click(screen.getByRole("button", { name: "with light drag" }));
    // D2: m = 1, k = 25, b = 0.5 (zeta = 0.05), F0 = 0, x0 = 0.1, v0 = 0, duration 20.
    expect(box(/^Mass/)).toHaveValue("1");
    expect(box(/^Spring constant/)).toHaveValue("25");
    expect(box(/^Damping coefficient/)).toHaveValue("0.5");
    expect(box(/^Drive amplitude/)).toHaveValue("0");
    expect(box(/^Initial displacement/)).toHaveValue("0.1");
    expect(box(/^Initial velocity/)).toHaveValue("0");
    expect(box(/^Duration/)).toHaveValue("20");
    await waitFor(() => expect(simulateCalls()).toHaveLength(3));
    expect(simulateCalls()[2]!.body.parameters).toEqual(PARAMS);
    expect(simulateCalls()[2]!.body.save_experiment).toBe(false);
  });

  it("'driven at its natural frequency' drives at w0 = sqrt(25/1) = 5 rad/s and runs unsaved", async () => {
    const { simulateCalls } = await renderLab();
    await userEvent.click(screen.getByRole("button", { name: "driven at its natural frequency" }));
    expect(box(/^Damping coefficient/)).toHaveValue("0.5");
    expect(box(/^Drive amplitude/)).toHaveValue("1");
    expect(box(/^Drive angular frequency/)).toHaveValue("5");
    expect(box(/^Initial displacement/)).toHaveValue("0");
    await waitFor(() => expect(simulateCalls()).toHaveLength(2));
    const body = simulateCalls()[1]!.body;
    expect(body.save_experiment).toBe(false);
    expect(body.parameters.drive_amplitude).toBe(1);
    expect(body.parameters.drive_angular_frequency).toBe(5);
    expect(body.parameters.initial_displacement).toBe(0);
  });
});

describe("OscillatorLab: the live numbers and the exact form", () => {
  it("a slider moved with the arrow keys runs once, after the keys stop", async () => {
    const { simulateCalls } = await renderLab();
    slider(/^Mass/).focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    // Log scale, 20 steps per decade: one step from 1 kg is 10^(1/20) = 1.122 -> 1.1 kg; two
    // steps are 10^(2/20) = 1.259 -> 1.3 kg (two significant figures).
    expect(slider(/^Mass/)).toHaveAttribute("aria-valuetext", "1.3 kilograms");
    expect(simulateCalls()).toHaveLength(1); // nothing yet: the run waits for the pause
    await waitFor(() => expect(simulateCalls()).toHaveLength(2));
    expect(simulateCalls()[1]!.body.parameters.mass).toBe(1.3);
    expect(simulateCalls()[1]!.body.save_experiment).toBe(false);
  });

  it("'Run with these numbers' sends the typed values and the chosen method, unsaved", async () => {
    const { simulateCalls } = await renderLab();
    await userEvent.clear(box(/^Spring constant/));
    await userEvent.type(box(/^Spring constant/), "40");
    await userEvent.selectOptions(form().getByLabelText("Method"), "Radau");
    await userEvent.click(screen.getByRole("button", { name: "Run with these numbers" }));
    await waitFor(() => expect(simulateCalls()).toHaveLength(2));
    const body = simulateCalls()[1]!.body;
    expect(body.parameters.spring_constant).toBe(40);
    expect(body.solver).toEqual({ ...SOLVER, method: "Radau" });
    expect(body.save_experiment).toBe(false);
  });

  it("blocks an invalid exact number: the field error shows and nothing is sent", async () => {
    const { simulateCalls } = await renderLab();
    simulateCalls().length = 0;
    const k = box(/^Spring constant/);
    await userEvent.clear(k);
    await userEvent.type(k, "0");
    await userEvent.click(screen.getByRole("button", { name: "Run with these numbers" }));
    expect(screen.getByText("Must be ≥ 0.000001")).toBeInTheDocument();
    expect(simulateCalls()).toHaveLength(1); // still only the run from mount
  });

  it("marks the results as out of date when an exact number changes, until it is changed back", async () => {
    await renderLab();
    expect(screen.queryByText(/inputs have changed/)).not.toBeInTheDocument();
    const b = box(/^Damping coefficient/);
    await userEvent.type(b, "5");
    expect(region("Visualisation").getByText(/inputs have changed/)).toBeInTheDocument();
    await userEvent.type(b, "{backspace}");
    expect(screen.queryByText(/inputs have changed/)).not.toBeInTheDocument();
  });
});

describe("OscillatorLab: keeping a run", () => {
  it("'Keep this run' resends the shown request with save_experiment true, then disappears", async () => {
    const { simulateCalls } = await renderLab();
    await userEvent.click(screen.getByRole("button", { name: "driven at its natural frequency" }));
    await waitFor(() => expect(simulateCalls()).toHaveLength(2));
    await userEvent.click(await screen.findByRole("button", { name: "Keep this run" }));
    await waitFor(() => expect(simulateCalls()).toHaveLength(3));
    const [, shown, kept] = simulateCalls();
    expect(shown!.body.save_experiment).toBe(false);
    expect(kept!.body).toEqual({ ...shown!.body, save_experiment: true });
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Keep this run" })).not.toBeInTheDocument(),
    );
    expect(statusLine()).toHaveTextContent("Saved to your experiment log.");
    expect(screen.getByRole("link", { name: "See it in the experiment log" })).toHaveAttribute(
      "href",
      "/experiments",
    );
  });

  it("is enabled for a fresh unsaved result and disabled once an exact number has changed", async () => {
    await renderLab();
    const keep = screen.getByRole("button", { name: "Keep this run" });
    expect(keep).toBeEnabled();
    await userEvent.type(box(/^Mass/), "5");
    expect(keep).toBeDisabled();
    await userEvent.type(box(/^Mass/), "{backspace}");
    expect(keep).toBeEnabled();
  });
});

describe("OscillatorLab: newer runs replace older ones", () => {
  /**
   * First simulate call is held until `release()`; later ones answer at once with DRIVEN. When
   * `honourSignal` is set the held call rejects with an AbortError when its signal aborts, as a
   * real fetch does.
   */
  function heldFirst(honourSignal: boolean) {
    let release: () => void = () => {};
    let n = 0;
    const signals: (AbortSignal | undefined)[] = [];
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      signals.push(init?.signal ?? undefined);
      const reply = (r: OscillatorResponse) =>
        new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json" } });
      if (n++ > 0) return Promise.resolve(reply(DRIVEN));
      return new Promise<Response>((resolve, reject) => {
        release = () => resolve(reply(DAMPED));
        if (honourSignal)
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("The operation was aborted.", "AbortError")),
          );
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    return { fetchMock, signals, release: () => release() };
  }

  it("a newer run aborts the older request, and no error is shown for it", async () => {
    const { fetchMock, signals } = heldFirst(true);
    render(<OscillatorLab />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole("button", { name: "driven at its natural frequency" }));
    await waitFor(() => expect(screen.getByTestId("result-sentence")).toBeInTheDocument());
    expect(signals[0]!.aborted).toBe(true);
    expect(signals[1]!.aborted).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(valueOf("Steady-state amplitude A (formula)")).toHaveTextContent("0.8 m");
  });

  it("an older response that arrives late never replaces the newer one", async () => {
    const { fetchMock, release } = heldFirst(false);
    render(<OscillatorLab />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole("button", { name: "driven at its natural frequency" }));
    await screen.findByTestId("result-sentence");
    expect(valueOf("Steady-state amplitude A (formula)")).toHaveTextContent("0.8 m");
    await act(async () => {
      release(); // the undriven answer, long after the driven one is on screen
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(valueOf("Steady-state amplitude A (formula)")).toHaveTextContent("0.8 m");
    expect(region("Validation").getByText("osc-run-2")).toBeInTheDocument();
    expect(region("Validation").queryByText("osc-run-1")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("OscillatorLab: the results", () => {
  it("labels every number in Results as numerical, exact or formula", async () => {
    await renderLab({ simulate: () => DRIVEN });
    const labels = [...screen.getByRole("region", { name: "Results" }).querySelectorAll("dt")].map(
      (dt) => dt.textContent ?? "",
    );
    expect(labels.length).toBeGreaterThanOrEqual(8);
    for (const l of labels) expect(l).toMatch(/\((numerical|exact|formula)\)$/);
  });

  it("shows the derived quantities with units, labelled by how they were obtained", async () => {
    await renderLab();
    const results = region("Results");
    expect(valueOf("Natural angular frequency ω₀ (formula)")).toHaveTextContent("5 rad/s");
    expect(valueOf("Damping rate γ (formula)")).toHaveTextContent("0.25 1/s");
    expect(valueOf("Damping ratio ζ (formula)")).toHaveTextContent("0.05");
    expect(valueOf("Quality factor Q (formula)")).toHaveTextContent("10");
    expect(valueOf("Regime (exact)")).toHaveTextContent(/underdamped/i);
    expect(valueOf("Damped angular frequency ω_d (formula)")).toHaveTextContent("4.99375 rad/s");
    expect(valueOf("Damped period T_d (formula)")).toHaveTextContent("1.2582 s");
    expect(valueOf("Final displacement (numerical)")).toHaveTextContent("0.02 m");
    expect(valueOf("Final velocity (numerical)")).toHaveTextContent("-0.2 m/s");
    expect(results.getByText(/adaptive Runge-Kutta solve/)).toHaveTextContent(
      "DOP853, rtol = 1e-10, atol = 1e-10",
    );
    expect(results.getByRole("button", { name: "Download time series (CSV)" })).toBeInTheDocument();
    expect(region("Assumptions").getByText("Damping is linear, F = -b v.")).toBeInTheDocument();
    expect(region("Validation").getByText("osc-run-1")).toBeInTheDocument();
  });

  it("states the result in a sentence above the figures", async () => {
    await renderLab();
    expect(region("Visualisation").getByTestId("result-sentence")).toHaveTextContent(/\S/);
  });

  it("shows the steady state of a driven run: amplitude, phase lag, peak", async () => {
    await renderLab({ simulate: () => DRIVEN });
    expect(valueOf("Steady-state amplitude A (formula)")).toHaveTextContent("0.8 m");
    expect(valueOf("Phase lag δ (formula)")).toHaveTextContent("1.5708 rad");
    expect(valueOf("Amplitude peak at ω_r (formula)")).toHaveTextContent("4.98749 rad/s");
    expect(valueOf("Peak amplitude A_max (formula)")).toHaveTextContent("0.801 m");
  });

  it("shows D12's nulls as absent, never as 0: undriven (no steady state)", async () => {
    await renderLab();
    for (const label of [
      "Steady-state amplitude A (formula)",
      "Phase lag δ (formula)",
      "Amplitude peak at ω_r (formula)",
      "Peak amplitude A_max (formula)",
    ]) {
      const v = valueOf(label);
      expect(v).toHaveTextContent(/^none/);
      expect(v).not.toHaveTextContent(/\d/); // no number at all, in particular no "0 m"
    }
  });

  it("shows D12's nulls as absent, never as 0: no damping (b = 0) has no Q and no steady state", async () => {
    await renderLab({ simulate: () => SIMPLE });
    expect(valueOf("Quality factor Q (formula)")).toHaveTextContent(/^none/);
    expect(valueOf("Quality factor Q (formula)")).not.toHaveTextContent(/\d/);
    // Undamped: wd = w0 and the period are present, as the backend sends them.
    expect(valueOf("Damped period T_d (formula)")).toHaveTextContent("1.2566 s");
    expect(valueOf("Steady-state amplitude A (formula)")).toHaveTextContent(/^none/);
    expect(valueOf("Regime (exact)")).toHaveTextContent(/undamped/i);
  });

  it("shows D12's nulls as absent, never as 0: overdamped has beta but no wd and no period", async () => {
    await renderLab({ simulate: () => OVERDAMPED });
    expect(valueOf("Regime (exact)")).toHaveTextContent(/overdamped/i);
    expect(valueOf("Overdamped rate β (formula)")).toHaveTextContent("3.3166 1/s");
    for (const label of ["Damped angular frequency ω_d (formula)", "Damped period T_d (formula)"]) {
      expect(valueOf(label)).toHaveTextContent(/^none/);
      expect(valueOf(label)).not.toHaveTextContent(/\d/);
    }
    expect(valueOf("Quality factor Q (formula)")).toHaveTextContent("0.41667");
  });

  it("shows the checks with their labels under Validation", async () => {
    await renderLab();
    const validation = region("Validation");
    const energy = validation.getByTestId("check-energy_balance");
    expect(energy).toHaveTextContent("Energy balance KE + PE + W_damp - W_drive = E0");
    expect(energy).toHaveTextContent("Pass");
    expect(validation.getByTestId("check-cost")).toHaveTextContent("Info");
    expect(validation.getByTestId("check-displacement_error")).toHaveTextContent("Pass");
  });
});

describe("OscillatorLab: the charts and the animation", () => {
  it("draws displacement (numerical solid, exact dashed, envelope dotted) and the energy", async () => {
    await renderLab();
    const vis = region("Visualisation");
    for (const name of [DISPLACEMENT, ENERGY]) {
      expect(vis.getByRole("img", { name })).toBeInTheDocument();
    }
    const disp = charts.get(DISPLACEMENT)!;
    expect(disp[0]!.name).toBe("Where the block is (computer)");
    expect(disp[0]!.x).toEqual([0, 10, 20]);
    expect(disp[0]!.y).toEqual([0.1, -0.05, 0.02]);
    expect(disp[1]!.name).toBe("Where the block is (exact formula)");
    expect(disp[1]!.line?.dash).toBe("dash");
    // The envelope +-R e^(-gamma t), dotted, only when underdamped: +e and -e.
    const env = disp.filter((t) => t.name?.startsWith("Fade-out limit"));
    expect(env).toHaveLength(2);
    expect(env.map((t) => t.line?.dash)).toEqual(["dot", "dot"]);
    expect(env[0]!.y).toEqual([0.1, 0.0082, 0.00067]);
    expect(env[1]!.y).toEqual([-0.1, -0.0082, -0.00067]);

    const energy = charts.get(ENERGY)!;
    const byName = (n: RegExp) => energy.find((t) => n.test(t.name ?? ""));
    expect(byName(/^Kinetic/)!.y).toEqual([0, 0.045, 0.02]);
    expect(byName(/^Potential/)!.y).toEqual([0.125, 0.03125, 0.005]);
    expect(byName(/damping/i)!.y).toEqual([0, 0.05, 0.1]);
    expect(byName(/drive/i)!.y).toEqual([0, 0, 0]);
  });

  it("draws no envelope when undamped or overdamped (the backend sends null)", async () => {
    await renderLab({ simulate: () => SIMPLE });
    expect(charts.get(DISPLACEMENT)!.map((t) => t.name)).toEqual([
      "Where the block is (computer)",
      "Where the block is (exact formula)",
    ]);
    document.body.innerHTML = "";
    await renderLab({ simulate: () => OVERDAMPED });
    expect(charts.get(DISPLACEMENT)!.map((t) => t.name)).toEqual([
      "Where the block is (computer)",
      "Where the block is (exact formula)",
    ]);
  });

  it("draws the resonance curve only when F0 > 0, with this run marked", async () => {
    await renderLab();
    expect(region("Visualisation").queryByRole("img", { name: RESONANCE })).not.toBeInTheDocument();
    expect(charts.has(RESONANCE)).toBe(false);
    document.body.innerHTML = "";

    await renderLab({ simulate: () => DRIVEN });
    expect(region("Visualisation").getByRole("img", { name: RESONANCE })).toBeInTheDocument();
    const res = charts.get(RESONANCE)!;
    expect(res.map((t) => t.name)).toEqual([
      "Amplitude (formula)",
      "Phase lag (formula)",
      "This run",
    ]);
    expect(res[0]!.x).toEqual([0, 5, 15]);
    expect(res[0]!.y).toEqual([0.0032, 0.8, 0.0042]);
    expect(res[1]!.y).toEqual([0, 1.5708, 3.1]);
    // This run: the drive frequency (5 rad/s) and its steady-state amplitude (0.8 m).
    expect(res[2]!.x).toEqual([5]);
    expect(res[2]!.y).toEqual([0.8]);
  });

  it("draws no resonance chart for an undriven undamped run, and says in a sentence what it did", async () => {
    await renderLab({ simulate: () => SIMPLE });
    expect(region("Visualisation").queryByRole("img", { name: RESONANCE })).toBeNull();
    expect(screen.getByTestId("result-sentence")).toHaveTextContent(/^No damping/);
  });

  it("shows the player and the scene in Visualisation after the run", async () => {
    await renderLab();
    expect(region("Visualisation").getByRole("button", { name: "Play" })).toBeEnabled();
    expect(region("Visualisation").getByTestId("marker-numerical")).toBeInTheDocument();
    expect(region("Visualisation").getByTestId("marker-reference")).toBeInTheDocument();
  });
});

describe("OscillatorLab: comparing two runs", () => {
  it("offers to pin the run on screen as the reference run, under its own heading", async () => {
    await renderLab();
    const heading = screen.getByRole("heading", { name: "Comparing two runs" });
    const section = heading.closest("section")!;
    expect(
      within(section).getByRole("button", { name: "Pin as reference run" }),
    ).toBeInTheDocument();
  });
});

describe("OscillatorLab: the resonance sweep panel", () => {
  it("shows the panel at once, and keeps the simulation boxes' labels unique", async () => {
    await renderLab();
    expect(sweepPanel().getByRole("button", { name: "Sweep drive frequency" })).toBeEnabled();
    // Both forms are on one page: the simulation's own labels must still find one box each.
    for (const label of [
      /^Mass/,
      /^Spring constant/,
      /^Damping coefficient/,
      /^Drive amplitude/,
      /^Duration/,
      /^Relative tolerance/,
      /^Absolute tolerance/,
    ]) {
      expect(box(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Method")).toHaveValue("DOP853");
    // The panel is not part of the simulation's regions.
    expect(region("Results").queryByRole("button", { name: "Sweep drive frequency" })).toBeNull();
  });

  it("sweeps with its own inputs, not the simulation form's, and leaves the simulation alone", async () => {
    const { calls } = await renderLab();
    calls.length = 0;
    await userEvent.clear(box(/^Damping coefficient/));
    await userEvent.type(box(/^Damping coefficient/), "5");
    await userEvent.click(sweepPanel().getByRole("button", { name: "Sweep drive frequency" }));
    expect(await screen.findByTestId("peak-frequency")).toHaveTextContent("4.9497");
    expect(calls.map((c) => c.call)).toEqual(["POST /api/v1/physics/oscillator/resonance-sweep"]);
    const sent = calls[0]!.body as { parameters: Record<string, number> };
    expect(sent.parameters.damping_coefficient).toBe(1); // the panel's default, not 5
    expect(Object.keys(sent.parameters)).not.toContain("drive_angular_frequency");
    // The simulation still shows the run from mount.
    expect(region("Validation").getByText("osc-run-1")).toBeInTheDocument();
  });

  it("keeps the sweep on screen when a simulation runs, and the simulation when a sweep runs", async () => {
    const { simulateCalls } = await renderLab({ simulate: () => DRIVEN });
    await userEvent.click(sweepPanel().getByRole("button", { name: "Sweep drive frequency" }));
    await screen.findByTestId("peak-frequency");
    await userEvent.click(screen.getByRole("button", { name: "Run with these numbers" }));
    await waitFor(() => expect(simulateCalls()).toHaveLength(2));
    expect(screen.getByTestId("peak-frequency")).toBeInTheDocument();
    expect(valueOf("Final displacement (numerical)")).toHaveTextContent("0.02 m");
    // Both runs have their own record; the simulation's checks are not the sweep's.
    expect(region("Validation").getByText("osc-run-2")).toBeInTheDocument();
    expect(sweepPanel().getByText("osc-sweep-1")).toBeInTheDocument();
    expect(region("Validation").queryByText("osc-sweep-1")).toBeNull();
  });

  it("reopens a saved sweep: fills the panel from the stored inputs, does not sweep, and shows the default simulation unsaved", async () => {
    window.history.pushState({}, "", "/physics/oscillator?run=0123456789abcdef");
    const { calls } = stubApi({
      stored: stored(SWEEP_ID, {
        parameters: {
          mass: 2.2,
          spring_constant: 41,
          damping_coefficient: 1.7,
          drive_amplitude: 0.6,
          omega_min: 2,
          omega_max: 9,
          settle_tolerance: 0.00001,
        },
        solver: { method: "RK45", rtol: 1e-9, atol: 1e-9 },
        n_frequencies: 33,
      }),
    });
    render(<OscillatorLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    const p = sweepPanel();
    expect(p.getByLabelText(/^Sweep mass/)).toHaveValue("2.2");
    expect(p.getByLabelText(/^Sweep spring constant/)).toHaveValue("41");
    expect(p.getByLabelText(/^Sweep damping coefficient/)).toHaveValue("1.7");
    expect(p.getByLabelText(/^Sweep drive amplitude/)).toHaveValue("0.6");
    expect(p.getByLabelText(/^Lowest drive frequency/)).toHaveValue("2");
    expect(p.getByLabelText(/^Highest drive frequency/)).toHaveValue("9");
    expect(p.getByLabelText(/^Settle tolerance/)).toHaveValue("0.00001");
    expect(p.getByLabelText(/^Number of frequencies/)).toHaveValue("33");
    expect(p.getByLabelText("Sweep solver method")).toHaveValue("RK45");
    expect(p.getByLabelText(/^Sweep relative tolerance/)).toHaveValue("1e-9");
    // The simulation keeps its defaults and runs them once, unsaved, so the page is not empty;
    // the sweep itself is not computed, and there is no error.
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(box(/^Mass/)).toHaveValue("1");
    expect(box(/^Damping coefficient/)).toHaveValue("0.5");
    expect(screen.queryByRole("alert")).toBeNull();
    const posts = calls.filter((c) => c.call.startsWith("POST"));
    expect(posts.map((c) => c.call)).toEqual(["POST /api/v1/physics/oscillator/simulate"]);
  });

  it("refuses a run of another model as before (no sweep panel change)", async () => {
    window.history.pushState({}, "", "/physics/oscillator?run=0123456789abcdef");
    stubApi({ stored: stored("economy.solow", {}) });
    render(<OscillatorLab />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/economy\.solow run/);
    expect(sweepPanel().getByLabelText(/^Sweep mass/)).toHaveValue("1");
  });
});
