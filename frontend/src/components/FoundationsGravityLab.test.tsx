import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { FoundationsGravityLab } from "./FoundationsGravityLab";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A shape fixture: the default orbit's response, curves cut to three points. The values the
// tests read were worked by hand with G = 6.6743e-11: GM = 3.98589e14 m³/s², r = 6.791e6 m,
// g = GM/r² = 8.64287 N/kg, v = √(GM/r) = 7661.18 m/s, T = 2π√(r³/GM) = 5569.52 s.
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
    id: "physics.foundations.gravity",
    version: "1.0.0",
    name: "IB Foundations: gravitational fields and circular orbits",
    description:
      "A small body on a circular orbit round a planet or star (field strength, orbital speed, period and Kepler's third law; for HL the potential, energies and escape speed), or the resultant field and potential on the line joining two bodies.",
  },
  setup: {
    kind: "circular_orbit",
    big_m: 5.972e24,
    radius: 6371000.0,
    m: 420000.0,
    r: 6791000.0,
    r_new: 42164000.0,
  },
  units: {
    mass: "kg",
    distance: "m",
    time: "s",
    speed: "m/s",
    field: "N/kg",
    force: "N",
    potential: "J/kg",
    energy: "J",
  },
  assumptions: [
    {
      id: "point_masses",
      statement:
        "Bodies are point masses, or spheres of uniform density treated as point masses at their centres (IB D.1 guidance). Fields inside a body are not computed.",
    },
  ],
  orbit: {
    g_surface: 9.81997,
    g_orbit: 8.64287,
    force: 3630010.0,
    speed: 7661.18,
    period: 5569.52,
    t2_over_r3: 9.90454e-14,
    four_pi_sq_over_gm: 9.90454e-14,
    potential: -58693700.0,
    kinetic: 12325700000000.0,
    potential_energy: -24651400000000.0,
    total_energy: -12325700000000.0,
    escape_speed: 10834.6,
    escape_speed_surface: 11186.0,
    launch_energy: 13950800000000.0,
    change_energy: 10340500000000.0,
    speed_new: 3074.62,
    engine_e: 1.11022e-16,
    engine_period: 5569.52,
    mass_ratio: 7.03282e-20,
  },
  orbit_curves: {
    r: [6371000.0, 6494032.890884231, 6619441.718393692],
    g: [9.819973426224687, 9.45140894958425, 9.096677481196],
    potential: [-62563050.69847748, -61377760.5837977, -60214926.417801246],
    period: [5060.908840098886, 5208.214146683759, 5359.8069941103395],
  },
  samples: {
    t: [0.0, 77.35443284525351, 154.70886569050703],
    x1: [-4.775987943737441e-13, -4.757813867701338e-13, -4.703429955285466e-13],
    y1: [-7.271765264406221e-45, -4.162547765902967e-14, -8.293416029892353e-14],
    x2: [6790999.999999999, 6765158.194741045, 6687829.450705905],
    y2: [1.0339757656912846e-25, 591874.6489993457, 1179244.7745361223],
  },
  line: null,
  line_curves: null,
  checks: [
    {
      id: "GF-THIRD-LAW",
      label: "Kepler's third law: T²/r³ = 4π²/(GM)",
      value: 0.0717391,
      threshold: 1.0,
      passed: true,
      kind: "exact_identity",
      note: "T from 2π√(r³/GM), compared with the constant 4π²/(GM): the same for every orbit round this body. Allowance C·ε·scale with C = 16, an engineering bound (not proved). Pass at or below 1.",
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
    if (u.endsWith("/gravity/presets")) return json([]);
    if (u.endsWith("/gravity/simulate")) return json(sim, status);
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

describe("FoundationsGravityLab", () => {
  it("sends the contract's default orbit and shows the hand-worked values with scope badges", async () => {
    const f = mockApi();
    render(<FoundationsGravityLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(f)[0] as unknown[])).toEqual({
      setup: {
        kind: "circular_orbit",
        big_m: 5.972e24,
        radius: 6.371e6,
        m: 420000,
        r: 6.791e6,
        r_new: 4.2164e7,
      },
    });
    const results = region("Results");
    const orbitG = results.getByRole("row", { name: /Field strength at the orbit/ });
    expect(orbitG).toHaveTextContent("8.64287 N/kg");
    expect(orbitG).toHaveTextContent("IB D.1 (SL and HL)");
    const speed = results.getByRole("row", { name: /Orbital speed √/ });
    expect(speed).toHaveTextContent("7661.18 m/s");
    expect(speed).toHaveTextContent("IB D.1 (HL)");
    expect(results.getByRole("row", { name: /^Period/ })).toHaveTextContent("5569.52 s");
    expect(screen.getByTestId("scene")).toBeInTheDocument();
  });

  it("switches to the field between two bodies and sends its five inputs", async () => {
    const f = mockApi({ ...SAMPLE, orbit: null, orbit_curves: null, samples: null });
    render(<FoundationsGravityLab />);
    await userEvent.click(screen.getByRole("button", { name: "Field between two bodies" }));
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(f)[0] as unknown[])).toEqual({
      setup: {
        kind: "field_on_line",
        m1: 5.972e24,
        r1: 6.371e6,
        m2: 7.346e22,
        r2: 1.737e6,
        d: 3.844e8,
      },
    });
  });

  it("shows the server's refusal", async () => {
    mockApi({ detail: "the orbit radius r must be larger than the body's radius R" }, 422);
    render(<FoundationsGravityLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("must be larger than");
  });
});
