import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { FoundationsShmLab } from "./FoundationsShmLab";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A shape fixture: the default spring's response, curves cut to three points. The values the
// tests read were worked by hand: m = 0.5 kg, k = 20 N/m, x₀ = 0.1 m -> ω = √40 = 6.32456 rad/s,
// T = 2π/√40 = 0.993459 s, ωx₀ = 0.632456 m/s, ω²x₀ = 4 m/s², E = ½kx₀² = 0.1 J.
const META = {
  run_id: "ib-run-9",
  created_at: "2026-01-01T00:00:00Z",
  input_hash: "c".repeat(64),
  output_digest: "d".repeat(64),
  simforge_version: "0.1.0",
  git_commit: "abc",
  python_implementation: "CPython",
  python_version: "3.12",
  numpy_version: "2",
  scipy_version: "1",
  platform: "test",
  cpu: "test",
  elapsed_ms: 1,
  experiment_saved: true,
};
const FIXTURE = {
  model: {
    id: "physics.foundations.shm",
    version: "1.0.0",
    name: "IB Foundations: simple harmonic motion",
    description:
      "A mass on a spring or a small-angle pendulum: x, v and a against time, a = −ω²x, the period, and for HL the phase angle and the exchange of kinetic and potential energy; the pendulum's SHM period beside its exact period.",
  },
  setup: {
    kind: "spring",
    m: 0.5,
    k: 20.0,
    x0: 0.1,
    phi: 0.0,
  },
  units: {
    mass: "kg",
    displacement: "m",
    time: "s",
    velocity: "m/s",
    acceleration: "m/s²",
    angular_frequency: "rad/s",
    frequency: "Hz",
    energy: "J",
    phase: "rad",
  },
  assumptions: [
    {
      id: "no_damping",
      statement:
        "No friction or air resistance: the amplitude and the total energy stay constant (damping is in the main Physics lab's oscillator).",
    },
  ],
  shm: {
    omega: 6.32456,
    frequency: 1.00658,
    period: 0.993459,
    amplitude: 0.1,
    max_speed: 0.632456,
    max_acceleration: 4.0,
    total_energy: 0.1,
    x_start: 0.0,
    v_start: 0.632456,
    period_exact: null,
    period_error: null,
    energy_exact: null,
  },
  curves: {
    t: [0.0, 0.012418235332245125, 0.02483647066449025],
    x: [0.0, 0.007845909572784495, 0.01564344650402309],
    v: [0.632455532033676, 0.6305058826997791, 0.6246689549345564],
    a: [-0.0, -0.3138363829113799, -0.6257378601609237],
    ek: [0.10000000000000003, 0.09938441702975691, 0.09755282581475773],
    ep: [0.0, 0.000615582970243114, 0.0024471741852423227],
    x_engine: [0.0, 0.007845909572880252, 0.015643446504684546],
  },
  checks: [
    {
      id: "SHM-ENERGY",
      label: "Ek + Ep = ½mω²x₀² at every instant",
      value: 0.078125,
      threshold: 1.0,
      passed: true,
      kind: "exact_identity",
      note: "Kinetic plus potential energy at each of the 161 times, against the total (HL); scale E. Allowance C·ε·scale with C = 16, an engineering bound (not proved). Pass at or below 1.",
    },
  ],
  notes: [],
};
const SAMPLE = { ...FIXTURE, metadata: META };

function mockApi(sim: unknown = SAMPLE, status = 200) {
  const json = (body: unknown, s = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status: s,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string) => {
    const u = String(url);
    if (u.endsWith("/shm/presets")) return json([]);
    if (u.endsWith("/shm/simulate")) return json(sim, status);
    return json({ detail: `unexpected ${u}` }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

const region = (name: string) => within(screen.getByRole("region", { name }));
const posts = (f: ReturnType<typeof mockApi>) =>
  f.mock.calls.filter((c) => String(c[0]).endsWith("/simulate"));
const bodyOf = (call: unknown[]) =>
  JSON.parse(((call[1] ?? {}) as RequestInit).body as string) as Record<string, unknown>;

describe("FoundationsShmLab", () => {
  it("sends the contract's default spring and shows hand-worked values with scope badges", async () => {
    const f = mockApi();
    render(<FoundationsShmLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(f)[0] as unknown[])).toEqual({
      setup: { kind: "spring", m: 0.5, k: 20, x0: 0.1, phi: 0 },
    });
    const results = region("Results");
    const period = results.getByRole("row", { name: /^Period T = 2π√\(m\/k\)/ });
    expect(period).toHaveTextContent("0.993459 s");
    expect(period).toHaveTextContent("IB C.1 (SL and HL)");
    const energy = results.getByRole("row", { name: /Total energy/ });
    expect(energy).toHaveTextContent("0.1 J");
    expect(energy).toHaveTextContent("IB C.1 (HL)");
    expect(screen.getByTestId("scene")).toBeInTheDocument();
  });

  it("switches to the pendulum and sends its five inputs", async () => {
    const f = mockApi({
      ...SAMPLE,
      setup: { kind: "pendulum", m: 0.2, length: 1, g: 9.81, theta0_deg: 10, phi: 0 },
      shm: { ...FIXTURE.shm, period_exact: 2.00989, period_error: 0.0019, energy_exact: 0.0298 },
    });
    render(<FoundationsShmLab />);
    await userEvent.click(screen.getByRole("button", { name: "Simple pendulum" }));
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(f)[0] as unknown[])).toEqual({
      setup: { kind: "pendulum", m: 0.2, length: 1, g: 9.81, theta0_deg: 10, phi: 0 },
    });
    expect(region("Results").getByRole("row", { name: /^Exact period/ })).toHaveTextContent(
      "Beyond IB",
    );
  });

  it("blocks an amplitude above 90° without calling the simulate endpoint", async () => {
    const f = mockApi();
    render(<FoundationsShmLab />);
    await userEvent.click(screen.getByRole("button", { name: "Simple pendulum" }));
    const th = screen.getByLabelText(/^Angular amplitude/);
    await userEvent.clear(th);
    await userEvent.type(th, "120");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(posts(f)).toHaveLength(0);
  });
});
