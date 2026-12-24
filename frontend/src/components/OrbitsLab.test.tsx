import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { TwoBodyPreset, TwoBodyResponse } from "@/lib/api/client";
import { OrbitsLab } from "./OrbitsLab";
import { STALE_INPUTS_NOTE } from "./Workspace";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// ---------------------------------------------------------------------------------------------
// A hand-made response (a shape fixture). Equal masses, a = 1e11 m, e = 0.5, so by hand:
//   periapsis a(1 - e) = 5e10 m and apoapsis a(1 + e) = 1.5e11 m;
//   T = 31 557 600 s = 365.25 days exactly (365.25 * 86 400);
//   the relative orbit starts at periapsis (5e10, 0), so with m1 = m2 each body is half of the
//   relative position from the barycentre: body 2 at +x/2 and body 1 at -x/2 (samples at t = 0,
//   T/2 at apoapsis, T back at periapsis).
// None of these numbers is produced by the code under test.
const T = 31557600;
const UNITS = {
  mass: "kg",
  position: "m",
  velocity: "m/s",
  time: "s",
  energy: "J",
  areal_velocity: "m²/s",
};
const META = {
  run_id: "orbit-run-1",
  created_at: "2026-01-01T00:00:00Z",
  input_hash: "c".repeat(64),
  simforge_version: "0.1.0",
  python_version: "3.12",
  numpy_version: "2",
  scipy_version: "1",
  platform: "test",
  elapsed_ms: 1,
  experiment_saved: true,
};
const check = (id: string) => ({
  id,
  label: `${id} label`,
  value: 1e-16,
  threshold: 1e-14,
  passed: true,
  kind: "numerical_diagnostic",
  note: `${id} note`,
});
const THIRD_LAW_NOTE = "Kepler's third law: T = 2π√(a³/μ) = 31557600 s. Exact by construction.";
const FEW_NOTE =
  "Only 2 samples per period (fewer than 50): the animation skips through the orbit.";

const SAMPLE = {
  model: {
    id: "physics.orbits.two_body",
    version: "1.0.0",
    name: "Two-body orbits",
    description: "",
  },
  m1: 1e30,
  m2: 1e30,
  x0: 5e10,
  y0: 0,
  vx0: 0,
  vy0: 3e4,
  duration: T,
  n_samples: 3,
  units: UNITS,
  assumptions: [{ id: "point_masses", statement: "The bodies are point masses." }],
  elements: {
    mu: 1.3e20,
    a: 1e11,
    e: 0.5,
    e_vec: [0.5, 0],
    omega: 0,
    h: 1.5e15,
    energy: -6.5e8,
    period: T,
    periapsis: 5e10,
    apoapsis: 1.5e11,
    escape_speed0: 7.2e4,
    speed0: 3e4,
    M0: 0,
  },
  third_law_period: T,
  periods_in_run: 1,
  periapsis_passages: 2,
  apoapsis_passages: 1,
  few_samples_per_period: false,
  kepler_max_iterations: 4,
  samples: {
    t: [0, T / 2, T],
    x1: [-2.5e10, 7.5e10, -2.5e10],
    y1: [0, 0, 0],
    x2: [2.5e10, -7.5e10, 2.5e10],
    y2: [0, 0, 0],
    x: [5e10, -1.5e11, 5e10],
    y: [0, 0, 0],
    vx: [0, 0, 0],
    vy: [3e4, -1e4, 3e4],
    r: [5e10, 1.5e11, 5e10],
    kinetic: [1, 1, 1],
    potential: [-2, -1, -2],
    total: [-1, -1, -1],
    areal_velocity: [7.5e14, 7.5e14, 7.5e14],
  },
  checks: ["KP-C1", "KP-C2", "KP-C3", "KP-C4"].map(check),
  notes: [THIRD_LAW_NOTE],
  metadata: META,
} as unknown as TwoBodyResponse;

// Real preset shape (backend/src/simforge/physics/orbits/schemas.py, PRESETS and PRESET_NOTES).
const PRESETS: TwoBodyPreset[] = [
  {
    id: "earth_sun",
    note: "The Earth around the Sun for one year.",
    request: {
      m1: 1.9884e30,
      m2: 5.9722e24,
      x0: 1.47e11,
      y0: 0,
      vx0: 0,
      vy0: 30286,
      duration: 3.1558e7,
    },
  },
  {
    id: "equal_binary",
    note: "Two stars of one solar mass each (e = 0.5).",
    request: { m1: 1.9884e30, m2: 1.9884e30, x0: 7.5e10, y0: 0, vx0: 0, vy0: 25000, duration: 1e8 },
  },
];

type Api = { presets?: TwoBodyPreset[]; sim?: unknown; simStatus?: number; experiment?: unknown };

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
    if (u.endsWith("/two-body/presets")) return json(presets);
    if (u.endsWith("/two-body/simulate")) return json(sim, simStatus);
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

async function run() {
  await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
  await screen.findByText(/Run complete/);
}

/** Chooses the unit a box is shown in. */
const setUnit = (label: string, unit: string) =>
  userEvent.selectOptions(screen.getByLabelText(`Unit: ${label}`), unit);

async function setText(el: HTMLElement, text: string) {
  await userEvent.clear(el);
  await userEvent.type(el, text);
}

/** The row of the elements table with this first-column label. */
const row = (label: string) =>
  within(region("Results").getByRole("row", { name: new RegExp(`^${label}`) }));

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("OrbitsLab: the form", () => {
  it("starts with the contract's default request: the Earth around the Sun for a year", () => {
    mockApi();
    render(<OrbitsLab />);
    // Defaults from TwoBodyRequest in backend/src/simforge/physics/orbits/schemas.py.
    expect(field(/^Mass m₁/)).toHaveValue("1");
    expect(field(/^Mass m₂/)).toHaveValue("1");
    expect(field(/^Relative position x₀/)).toHaveValue("0.983301");
    expect(field(/^Relative position y₀/)).toHaveValue("0");
    expect(field(/^Relative velocity, x/)).toHaveValue("0");
    expect(field(/^Relative velocity, y/)).toHaveValue("30.2864");
    expect(field(/^Duration/)).toHaveValue("365.257");
    expect(field(/^Samples/)).toHaveValue("401");
  });

  it("blocks a mass below the contract's 1 kg without calling the simulate endpoint", async () => {
    const fetchMock = mockApi();
    render(<OrbitsLab />);
    await setText(field(/^Mass m₁/), "0");
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(screen.getByText("Must be ≥ 1 kg")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("blocks a fractional sample count (whole numbers only)", async () => {
    const fetchMock = mockApi();
    render(<OrbitsLab />);
    await setText(field(/^Samples/), "10.5");
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(screen.getByText(/Must be a whole number/)).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });
});

describe("OrbitsLab: running", () => {
  it("submits the request built from the fields", async () => {
    const fetchMock = mockApi();
    render(<OrbitsLab />);
    await setUnit("Mass m₂", "kg");
    await setText(field(/^Mass m₂/), "2e30");
    await setText(field(/^Relative velocity, y/), "25");
    await setText(field(/^Samples/), "50");
    await run();
    const calls = posts(fetchMock);
    expect(calls).toHaveLength(1);
    const call = calls[0]! as unknown[];
    expect(call[0]).toBe("/api/v1/physics/orbits/two-body/simulate");
    expect((call[1] as RequestInit).method).toBe("POST");
    expect(JSON.parse(bodyOf(call))).toEqual({
      m1: 1.988409870698051e30,
      m2: 2e30,
      x0: 147099733358.89624,
      y0: 0,
      vx0: 0,
      vy0: 25000,
      duration: 31558195.965114955,
      n_samples: 50,
    });
  });

  it("shows the server's message when the request is refused", async () => {
    mockApi({ sim: { detail: "the orbit is not bound (energy 3e8 J/kg)" }, simStatus: 422 });
    render(<OrbitsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/not bound/);
    expect(screen.queryByText(/Run complete/)).not.toBeInTheDocument();
  });

  it("the stale note appears when a field is edited after a run, not before", async () => {
    mockApi();
    render(<OrbitsLab />);
    await run();
    expect(screen.queryByText(STALE_INPUTS_NOTE)).not.toBeInTheDocument();
    await setText(field(/^Mass m₂/), "3e30");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });
});

describe("OrbitsLab: the results (the fixture's numbers are worked in its header)", () => {
  it("shows a, e, the period in seconds and days, and the apsides, each with its label", async () => {
    mockApi();
    render(<OrbitsLab />);
    await run();
    expect(row("Semi-major axis").getByText("1e11 m")).toBeInTheDocument();
    expect(row("Eccentricity").getByText("0.5")).toBeInTheDocument();
    expect(row("Period T").getByText(/3\.15576e7 s = 365\.25 days/)).toBeInTheDocument();
    expect(row("Period T").getByText(/formula/)).toBeInTheDocument();
    expect(row("Periapsis a\\(").getByText("5e10 m")).toBeInTheDocument();
    expect(row("Apoapsis a\\(").getByText("1.5e11 m")).toBeInTheDocument();
    expect(row("Semi-major axis").getByText(/formula/)).toBeInTheDocument();
  });

  it("shows the escape speed against the speed, and the passage counts and Kepler iterations", async () => {
    mockApi();
    render(<OrbitsLab />);
    await run();
    expect(
      row("Escape speed").getByText(/72000 m\/s vs 30000 m\/s \(below the escape speed/),
    ).toBeInTheDocument();
    expect(row("Periapsis and apoapsis passages").getByText("2 and 1")).toBeInTheDocument();
    const kepler = row("Kepler iterations");
    expect(kepler.getByText("4")).toBeInTheDocument();
    expect(kepler.getByText(/numerical/)).toBeInTheDocument();
  });

  it("the third-law row shows both periods and says it is exact by construction", async () => {
    mockApi();
    render(<OrbitsLab />);
    await run();
    const law = row("Kepler's third law");
    expect(law.getByText(/3\.15576e7 s and 3\.15576e7 s/)).toBeInTheDocument();
    expect(
      law.getByText("exact by construction; the independent check is in the tests"),
    ).toBeInTheDocument();
    // The backend's own third-law note is not repeated below the table.
    expect(screen.queryByText(THIRD_LAW_NOTE)).not.toBeInTheDocument();
  });

  it("shows the few-samples note only when the response carries it", async () => {
    mockApi({
      sim: { ...SAMPLE, few_samples_per_period: true, notes: [THIRD_LAW_NOTE, FEW_NOTE] },
    });
    const { unmount } = render(<OrbitsLab />);
    await run();
    expect(screen.getByTestId("run-note")).toHaveTextContent(FEW_NOTE);
    expect(screen.getByTestId("scene-caption")).toHaveTextContent(/skip through the orbit/);
    unmount();
    mockApi();
    render(<OrbitsLab />);
    await run();
    expect(screen.queryByTestId("run-note")).not.toBeInTheDocument();
    expect(screen.getByTestId("scene-caption")).not.toHaveTextContent(/skip through/);
  });

  it("names the four charts: paths, separation, energies and areal velocity", async () => {
    mockApi();
    render(<OrbitsLab />);
    await run();
    for (const name of [
      /^Paths of both bodies about the barycentre/,
      /^Separation r against time/,
      /^Kinetic, potential and total energy/,
      /^Areal velocity against time \(flat: Kepler's second law\)/,
    ]) {
      expect(region("Visualisation").getByRole("img", { name })).toBeInTheDocument();
    }
  });

  it("shows the four checks and the assumptions of the run", async () => {
    mockApi();
    render(<OrbitsLab />);
    await run();
    for (const id of ["KP-C1", "KP-C2", "KP-C3", "KP-C4"]) {
      expect(region("Validation").getByTestId(`check-${id}`)).toHaveTextContent("Pass");
    }
    expect(region("Assumptions").getByText("The bodies are point masses.")).toBeInTheDocument();
  });

  it("offers one CSV download: the samples", async () => {
    mockApi();
    render(<OrbitsLab />);
    await run();
    const group = within(screen.getByRole("group", { name: "Download as CSV" }));
    expect(group.getAllByRole("button")).toHaveLength(1);
    expect(group.getByRole("button", { name: /^Download orbit samples/ })).toBeInTheDocument();
  });

  it("draws the scene of the run: two bodies and the barycentre", async () => {
    mockApi();
    render(<OrbitsLab />);
    await run();
    expect(screen.getByTestId("body-1")).toBeInTheDocument();
    expect(screen.getByTestId("body-2")).toBeInTheDocument();
    expect(screen.getByTestId("barycentre")).toBeInTheDocument();
  });
});

describe("OrbitsLab: the presets", () => {
  it("shows one button per preset the server lists", async () => {
    mockApi({ presets: PRESETS });
    render(<OrbitsLab />);
    expect(await screen.findByRole("button", { name: "Earth and Sun" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "equal binary" })).toBeInTheDocument();
  });

  it("a preset loads its request into the fields and shows its note, sending nothing", async () => {
    const fetchMock = mockApi({ presets: PRESETS });
    render(<OrbitsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "equal binary" }));
    expect(field(/^Mass m₂/)).toHaveValue("0.999995");
    expect(field(/^Relative velocity, y/)).toHaveValue("25");
    expect(field(/^Duration/)).toHaveValue("1157.41");
    expect(screen.getByText(PRESETS[1]!.note)).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("an edit after a preset removes the preset's note", async () => {
    mockApi({ presets: PRESETS });
    render(<OrbitsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "Earth and Sun" }));
    expect(screen.getByText(PRESETS[0]!.note)).toBeInTheDocument();
    await setText(field(/^Samples/), "100");
    expect(screen.queryByText(PRESETS[0]!.note)).not.toBeInTheDocument();
  });
});

describe("OrbitsLab: reopening a saved run with ?run=", () => {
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
  const open = () => window.history.pushState({}, "", "/physics/orbits?run=0123456789abcdef");

  it("loads the stored inputs, runs nothing, and Run sends exactly them", async () => {
    // Values no preset uses.
    const inputs = {
      m1: 3e30,
      m2: 4e29,
      x0: 2.5e11,
      y0: 1e10,
      vx0: -100,
      vy0: 2.2e4,
      duration: 5e7,
      n_samples: 123,
    };
    const fetchMock = mockApi({ experiment: record("physics.orbits.two_body", inputs) });
    open();
    render(<OrbitsLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    expect(field(/^Mass m₁/)).toHaveValue("1.50874");
    expect(field(/^Mass m₂/)).toHaveValue("0.201166");
    expect(field(/^Relative position x₀/)).toHaveValue("1.67115");
    expect(field(/^Relative position y₀/)).toHaveValue("0.0668459");
    expect(field(/^Relative velocity, x/)).toHaveValue("-0.1");
    expect(field(/^Relative velocity, y/)).toHaveValue("22");
    expect(field(/^Duration/)).toHaveValue("578.704");
    expect(field(/^Samples/)).toHaveValue("123");
    expect(posts(fetchMock)).toHaveLength(0);
    await run();
    expect(JSON.parse(bodyOf(posts(fetchMock)[0]!))).toEqual(inputs);
  });

  it("a run of another model is refused with a message", async () => {
    mockApi({ experiment: record("physics.oscillator", {}) });
    open();
    render(<OrbitsLab />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/can't open here/);
  });
});
