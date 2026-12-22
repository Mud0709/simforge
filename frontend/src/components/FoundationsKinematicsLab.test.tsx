import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { FoundationsKinematicsLab } from "./FoundationsKinematicsLab";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A shape fixture: the default line motion's response, curves cut to three points. The values
// the tests read were worked by hand: u = 4 m/s, a = −2 m/s², T = 5 s -> v = 4 − 10 = −6 m/s,
// s = 20 − 25 = −5 m; it turns at t = 2 s after 4 m and comes back 9 m: 13 m travelled.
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
    id: "physics.foundations.kinematics",
    version: "1.0.0",
    name: "IB Foundations: kinematics and motion graphs",
    description:
      "Motion on a line with constant acceleration (s-t, v-t and a-t graphs, with gradient and area read-outs) or a projectile without fluid resistance (independent horizontal and vertical motions), with an optional qualitative drag comparison.",
  },
  setup: {
    kind: "line",
    u: 4.0,
    a: -2.0,
    duration: 5.0,
  },
  units: {
    time: "s",
    displacement: "m",
    velocity: "m/s",
    acceleration: "m/s²",
    angle: "degrees",
  },
  assumptions: [
    {
      id: "constant_acceleration",
      statement:
        "The acceleration is constant (on a line, as entered; for a projectile, g downwards), so the suvat equations hold exactly.",
    },
  ],
  line: {
    v_end: -6.0,
    s_end: -5.0,
    distance: 13.0,
    turnaround_time: 2.0,
    average_velocity: -1.0,
    area_under_vt: -5.0,
    gradient_mid: -1.0,
    v_mid: -1.0,
  },
  line_curves: {
    t: [0.0, 0.025, 0.05],
    s: [0.0, 0.099375, 0.1975],
    v: [4.0, 3.95, 3.9],
    a: [-2.0, -2.0, -2.0],
  },
  projectile: null,
  projectile_curves: null,
  checks: [
    {
      id: "KIN-SUVAT",
      label: "v² = u² + 2as at every time",
      value: 0.0102041,
      threshold: 1.0,
      passed: true,
      kind: "exact_identity",
      note: "v from v = u + at and s from s = ut + ½at², then the third suvat equation, at 201 times; scale (|u| + |a|T)². Allowance C·ε·scale with C = 16, an engineering bound (not proved). Pass at or below 1.",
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
    if (u.endsWith("/kinematics/presets")) return json([]);
    if (u.endsWith("/kinematics/simulate")) return json(sim, status);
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

describe("FoundationsKinematicsLab", () => {
  it("sends the contract's default line motion and shows the hand-worked values", async () => {
    const f = mockApi();
    render(<FoundationsKinematicsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(f)[0] as unknown[])).toEqual({
      setup: { kind: "line", u: 4, a: -2, duration: 5 },
    });
    const results = region("Results");
    expect(results.getByRole("row", { name: /^Final velocity/ })).toHaveTextContent("-6 m/s");
    expect(results.getByRole("row", { name: /^Distance travelled/ })).toHaveTextContent("13 m");
    expect(results.getByRole("row", { name: /^Displacement/ })).toHaveTextContent(
      "IB A.1 (SL and HL)",
    );
    expect(
      region("Visualisation").getByRole("img", {
        name: /^Displacement, velocity and acceleration/,
      }),
    ).toBeInTheDocument();
  });

  it("switches to the projectile and sends its six inputs", async () => {
    const f = mockApi({
      ...SAMPLE,
      setup: {
        kind: "projectile",
        speed: 20,
        angle_deg: 45,
        height: 0,
        g: 9.81,
        mass: 0.5,
        drag_coefficient: 0,
      },
      line: null,
      line_curves: null,
      projectile: {
        ux: 14.1421,
        uy: 14.1421,
        time_of_flight: 2.88321,
        range: 40.7747,
        max_height: 10.1937,
        apex_time: 1.4416,
        impact_speed: 20,
        impact_angle_deg: 45,
        drag_range: null,
        drag_time_of_flight: null,
        drag_max_height: null,
      },
      projectile_curves: {
        t: [0, 1, 2.88321],
        x: [0, 14.1, 40.8],
        y: [0, 9.2, 0],
        vx: [14.1, 14.1, 14.1],
        vy: [14.1, 4.3, -14.1],
      },
    });
    render(<FoundationsKinematicsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Projectile" }));
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(f)[0] as unknown[])).toEqual({
      setup: {
        kind: "projectile",
        speed: 20,
        angle_deg: 45,
        height: 0,
        g: 9.81,
        mass: 0.5,
        drag_coefficient: 0,
      },
    });
    expect(region("Results").getByRole("row", { name: /^Range/ })).toHaveTextContent("40.7747 m");
  });

  it("blocks an angle above 90° without calling the simulate endpoint", async () => {
    const f = mockApi();
    render(<FoundationsKinematicsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Projectile" }));
    const th = screen.getByLabelText(/^Launch angle/);
    await userEvent.clear(th);
    await userEvent.type(th, "95");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(posts(f)).toHaveLength(0);
  });
});
