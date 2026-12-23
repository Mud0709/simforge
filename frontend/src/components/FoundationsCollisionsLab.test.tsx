import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { FoundationsCollisionsLab } from "./FoundationsCollisionsLab";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A hand-made response (a shape fixture), the plan's example worked by hand:
// m = (1, 3), u = (4, 0), e = 1 → v = (−2, 2); p = 4 before and after; Ek = 8 J before and
// after; J on body 2 = 3·(2 − 0) = 6 N s; over Δt = 0.1 s the average force is 60 N.
const META = {
  run_id: "ib-run-1",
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
const SAMPLE = {
  model: {
    id: "physics.foundations.collisions",
    version: "1.0.0",
    name: "IB Foundations: momentum, impulse and collisions",
    description: "",
  },
  setup: { kind: "collision_1d", m1: 1, m2: 3, u1: 4, u2: 0, e: 1 },
  contact_time: 0.1,
  units: { mass: "kg", velocity: "m/s", energy: "J", time: "s", force: "N", impulse: "N s" },
  assumptions: [{ id: "isolated", statement: "No external force acts." }],
  bodies: [
    {
      mass: 1,
      u: [4, 0],
      v: [-2, 0],
      p_before: [4, 0],
      p_after: [-2, 0],
      ke_before: 8,
      ke_after: 2,
      impulse: [-6, 0],
    },
    {
      mass: 3,
      u: [0, 0],
      v: [2, 0],
      p_before: [0, 0],
      p_after: [6, 0],
      ke_before: 0,
      ke_after: 6,
      impulse: [6, 0],
    },
  ],
  p_before: [4, 0],
  p_after: [4, 0],
  ke_before: 8,
  ke_after: 8,
  ke_change: 0,
  com_velocity: [1, 0],
  outcome: "elastic",
  impulse_magnitude: 6,
  pulse: { t: [0, 0.05, 0.1], force: [0, 94.2, 0], average_force: 60, peak_force: 94.2 },
  frames: { t: [-1, 0, 1], x1: [-4, 0, -2], x2: [0, 0, 2] },
  checks: [
    {
      id: "FC-MOMENTUM",
      label: "Momentum conserved",
      value: 0,
      threshold: 1,
      passed: true,
      kind: "exact_identity",
      note: "n",
    },
  ],
  notes: [],
  metadata: META,
};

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
    if (u.endsWith("/collisions/presets")) return json([]);
    if (u.endsWith("/collisions/simulate")) return json(sim, status);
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

describe("FoundationsCollisionsLab", () => {
  it("sends the contract's default 1-D request and shows the hand-worked outcome", async () => {
    const f = mockApi();
    render(<FoundationsCollisionsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(f)[0] as unknown[])).toEqual({
      setup: { kind: "collision_1d", m1: 1, m2: 3, u1: 4, u2: 0, e: 1 },
      contact_time: 0.1,
    });
    const results = region("Results");
    expect(results.getByTestId("outcome")).toHaveTextContent("Elastic");
    expect(results.getByRole("row", { name: /Velocity v₂ after/ })).toHaveTextContent("2 m/s");
    expect(results.getByRole("row", { name: /Average force/ })).toHaveTextContent("60 N");
    // D12: e is an extension, the pulse shape a modelling choice.
    expect(results.getByRole("row", { name: /Velocity v₂ after/ })).toHaveTextContent("Extension");
    expect(results.getByRole("row", { name: /Peak force/ })).toHaveTextContent("Modelling choice");
    expect(results.getByRole("row", { name: /Total momentum after/ })).toHaveTextContent(
      "IB syllabus (A.2)",
    );
    expect(screen.getByTestId("scene")).toBeInTheDocument();
  });

  it("switches to the HL 2-D case and sends its eight inputs", async () => {
    const f = mockApi({ ...SAMPLE, setup: { kind: "collision_2d" }, frames: null });
    render(<FoundationsCollisionsLab />);
    await userEvent.click(screen.getByRole("button", { name: /Collision in a plane \(HL\)/ }));
    expect(screen.getByLabelText(/^v₁ y-component after/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(f)[0] as unknown[])).toEqual({
      setup: {
        kind: "collision_2d",
        m1: 1,
        m2: 1,
        u1x: 4,
        u1y: 0,
        u2x: 0,
        u2y: 0,
        v1x: 2,
        v1y: 2,
      },
      contact_time: 0.1,
    });
    expect(
      region("Visualisation").getByRole("img", { name: /Momentum vectors, tip to tail/ }),
    ).toBeInTheDocument();
  });

  it("blocks e above 1 without calling the simulate endpoint", async () => {
    const f = mockApi();
    render(<FoundationsCollisionsLab />);
    const e = screen.getByLabelText(/^Coefficient of restitution/);
    await userEvent.clear(e);
    await userEvent.type(e, "1.5");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(posts(f)).toHaveLength(0);
  });

  it("shows the server's refusal", async () => {
    mockApi({ detail: "u1 must be greater than u2" }, 422);
    render(<FoundationsCollisionsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("u1 must be greater than u2");
  });
});
