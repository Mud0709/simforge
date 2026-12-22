import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { DiscsPreset, DiscsResponse } from "@/lib/api/client";
import { CollisionsLab } from "./CollisionsLab";
import { DiscsLab } from "./DiscsLab";
import { finalAngle } from "./DiscsResults";
import { STALE_INPUTS_NOTE } from "./Workspace";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// ---------------------------------------------------------------------------------------------
// Hand-made responses (shape fixtures). Every number is worked by hand from the inputs with the
// closed forms of docs/plans/ROADMAP_4_2_PLAN.md (R1: the impulse acts along the line of centres
// n, the normal closing speed reverses with factor e; R2: the 90 degree rule); none is produced by
// the code under test.
//
// NINETY (R2): m = 1 and R = 0.5 for both discs (so sigma = R1 + R2 = 1), e = 1, no walls reached.
//   Disc 1 at (1, 2.5) with v = (2, 0); disc 2 at (4, 2) at rest. The box is 8 x 5.
//   Contact when |(4 - 1 - 2t, 2 - 2.5)| = 1: (3 - 2t)^2 + 0.25 = 1, so 3 - 2t = sqrt(3)/2 and
//   t = 3/2 - sqrt(3)/4 = 1.0669873 s (the smaller root: the first contact).
//   n = (sqrt(3)/2, -1/2) (from disc 1 to disc 2), v . n = sqrt(3), so (equal masses, e = 1)
//   J = m (v . n) n = (3/2, -sqrt(3)/2) on disc 2 and the impulse on disc 1 is -J = (-3/2, sqrt(3)/2).
//   v2' = (3/2, -sqrt(3)/2), v1' = (2, 0) - (3/2, -sqrt(3)/2) = (1/2, sqrt(3)/2).
//   v1' . v2' = 3/4 - 3/4 = 0, so the angle between them is 90 degrees. dKE = 0, P = (2, 0).
//   KE0 = 2 J, KE_end = 1/2 (1/4 + 3/4) + 1/2 (9/4 + 3/4) = 1/2 + 3/2 = 2 J.
//   Samples at t = 0, t1, 2.5: positions are the start plus v times the time since the last event.
const S3 = Math.sqrt(3);
const H = S3 / 2; // sqrt(3)/2
const T1 = 1.5 - S3 / 4;
const TAIL = 2.5 - T1;
const check = (id: string, label: string, value: number) => ({
  id,
  label,
  value,
  threshold: 1,
  passed: true,
  kind: "exact_identity",
  note: `${label} note`,
});
const UNITS = {
  mass: "kg",
  radius: "m",
  position: "m",
  velocity: "m/s",
  time: "s",
  impulse: "N s",
  momentum: "kg m/s",
  angular_momentum: "kg m²/s",
  energy: "J",
};
const META = {
  run_id: "disc-run-1",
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
const DISC = { mass: 1, radius: 0.5 };

const NINETY = {
  model: {
    id: "physics.collisions.discs",
    version: "1.0.0",
    name: "Discs in a box (event-driven)",
    description: "",
  },
  discs: [
    { ...DISC, x0: 1, y0: 2.5, vx0: 2, vy0: 0 },
    { ...DISC, x0: 4, y0: 2, vx0: 0, vy0: 0 },
  ],
  box_width: 8,
  box_height: 5,
  restitution: 1,
  wall_restitution: 1,
  duration: 2.5,
  max_events: 1000,
  n_samples: 3,
  units: UNITS,
  assumptions: [{ id: "rigid_smooth_discs", statement: "Discs are rigid and smooth." }],
  events: [
    {
      t: T1,
      kind: "pair",
      i: 0,
      j: 1,
      impulse: [-1.5, H],
      dke: 0,
      v_after: [
        [0.5, H],
        [1.5, -H],
      ],
      momentum: [2, 0],
      simultaneous: false,
    },
  ],
  events_total: 1,
  wall_events: 0,
  simultaneous_events: 0,
  stopped_reason: "duration",
  t_end: 2.5,
  collapse_flag: false,
  frames_skip_collisions: false,
  samples: {
    t: [0, T1, 2.5],
    x: [
      [1, 1 + 2 * T1, 1 + 2 * T1 + 0.5 * TAIL],
      [4, 4, 4 + 1.5 * TAIL],
    ],
    y: [
      [2.5, 2.5, 2.5 + H * TAIL],
      [2, 2, 2 - H * TAIL],
    ],
    vx: [
      [2, 0.5, 0.5],
      [0, 1.5, 1.5],
    ],
    vy: [
      [0, H, H],
      [0, -H, -H],
    ],
  },
  p0: [2, 0],
  p_end: [2, 0],
  v_end: [
    [0.5, H],
    [1.5, -H],
  ],
  ke0: 2,
  ke_end: 2,
  angular_momentum0: 0,
  wall_impulse_total: [0, 0],
  dke_total: 0,
  checks: [
    check("CD-C1", "Momentum bookkeeping", 0),
    check("CD-C2", "Energy bookkeeping", 0),
    check("CD-C3", "No overlap", 0),
    check("CD-C4", "Collisions between discs", 0),
  ],
  notes: [] as string[],
  metadata: META,
} as unknown as DiscsResponse;

/** Shape fixtures only (the physics of collapse and simultaneity is tested in the backend). */
const withFlags = (over: Partial<DiscsResponse>, runId: string): DiscsResponse =>
  ({ ...NINETY, ...over, metadata: { ...META, run_id: runId } }) as DiscsResponse;

// Real preset requests (backend/src/simforge/physics/collisions/discs_schemas.py, PRESETS).
const PRESETS: DiscsPreset[] = [
  {
    id: "ninety_degrees",
    note: "Equal masses, elastic, the target at rest: the two discs leave 90° apart.",
    request: {
      discs: [
        { mass: 1, radius: 0.5, x0: 1, y0: 2.5, vx0: 2, vy0: 0 },
        { mass: 1, radius: 0.5, x0: 4, y0: 2, vx0: 0, vy0: 0 },
      ],
      box_width: 8,
      box_height: 5,
      duration: 2.5,
    },
  },
  {
    id: "head_on",
    note: "Two discs on one horizontal line, e = 0.8.",
    request: {
      discs: [
        { mass: 1, radius: 0.5, x0: 1, y0: 2.5, vx0: 2, vy0: 0 },
        { mass: 2, radius: 0.5, x0: 4, y0: 2.5, vx0: -1, vy0: 0 },
      ],
      box_width: 8,
      box_height: 5,
      restitution: 0.8,
      duration: 6,
    },
  },
  {
    id: "wall_bounce",
    note: "One disc at 30° to the wall's normal, elastic.",
    request: {
      discs: [{ mass: 1, radius: 0.5, x0: 2, y0: 2, vx0: 1.7320508075688772, vy0: 1 }],
      box_width: 6,
      box_height: 6,
      duration: 3,
    },
  },
];

type Api = { presets?: DiscsPreset[]; sim?: unknown; simStatus?: number; experiment?: unknown };

/** Routes the endpoints the page uses; the line view's presets answer [] and its POST is a 500. */
function mockApi({ presets = [], sim = NINETY, simStatus = 200, experiment }: Api = {}) {
  const json = (body: unknown, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string) => {
    const u = String(url);
    if (u.endsWith("/discs/presets")) return json(presets);
    if (u.endsWith("/line/presets")) return json([]);
    if (u.endsWith("/discs/simulate")) return json(sim, simStatus);
    if (/\/experiments\/[^/?]+$/.test(u) && experiment !== undefined) return json(experiment);
    return json({ detail: `unexpected ${u}` }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const region = (name: string) => within(screen.getByRole("region", { name }));
const disc = (n: number) => within(screen.getByRole("group", { name: `Disc ${n}` }));
const block = (n: number) => within(screen.getByRole("group", { name: `Block ${n}` }));
const field = (label: RegExp) => screen.getByLabelText(label);
const bodyOf = (call: unknown[]) => ((call[1] ?? {}) as RequestInit).body as string;
const posts = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter((c) => String(c[0]).endsWith("/simulate"));
const radio = (name: string) => screen.getByRole("radio", { name });

async function run() {
  await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
  await screen.findByText(/Run complete/);
}

async function setText(el: HTMLElement, text: string) {
  await userEvent.clear(el);
  await userEvent.type(el, text);
}

/** The value shown beside a Results label (the label is a <dt>, its value the next <dd>). */
const valueOf = (label: string) => region("Results").getByText(label).nextSibling;

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("DiscsLab: the form", () => {
  it("starts with the contract's default request: two discs, an 8 x 5 box, e = e_w = 1", () => {
    mockApi();
    render(<DiscsLab />);
    // Defaults typed from _default_discs and DiscsRequest in
    // backend/src/simforge/physics/collisions/discs_schemas.py:32-62.
    const expected: [number, string, string, string, string, string, string][] = [
      [1, "1", "0.5", "1", "2.5", "2", "0"],
      [2, "1", "0.5", "4", "2", "0", "0"],
    ];
    for (const [n, mass, radius, x0, y0, vx, vy] of expected) {
      expect(disc(n).getByLabelText(/^Mass/)).toHaveValue(mass);
      expect(disc(n).getByLabelText(/^Radius/)).toHaveValue(radius);
      expect(disc(n).getByLabelText(/^Centre x₀/)).toHaveValue(x0);
      expect(disc(n).getByLabelText(/^Centre y₀/)).toHaveValue(y0);
      expect(disc(n).getByLabelText(/^Velocity vₓ/)).toHaveValue(vx);
      expect(disc(n).getByLabelText(/^Velocity v_y/)).toHaveValue(vy);
    }
    expect(screen.queryByRole("group", { name: "Disc 3" })).not.toBeInTheDocument();
    expect(field(/^Box width/)).toHaveValue("8");
    expect(field(/^Box height/)).toHaveValue("5");
    expect(field(/^Restitution e \(discs\)/)).toHaveValue("1");
    expect(field(/^Restitution e_w/)).toHaveValue("1");
    expect(field(/^Duration/)).toHaveValue("4");
    expect(field(/^Event cap/)).toHaveValue("1000");
    expect(field(/^Samples/)).toHaveValue("401");
  });

  it("blocks invalid input without calling the simulate endpoint (e below 0.01 is the line view's)", async () => {
    const fetchMock = mockApi();
    render(<DiscsLab />);
    await setText(field(/^Restitution e \(discs\)/), "0.005");
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    // e is bounded to [0.01, 1] by the contract (discs_schemas.py:48-53).
    expect(screen.getByText("Must be ≥ 0.01")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("blocks a disc field outside its bounds (radius 0 is below the contract's 0.001)", async () => {
    const fetchMock = mockApi();
    render(<DiscsLab />);
    await setText(disc(1).getByLabelText(/^Radius/), "0");
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(screen.getByText("Must be ≥ 0.001")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });
});

describe("DiscsLab: running", () => {
  it("submits the request built from the fields", async () => {
    const fetchMock = mockApi();
    render(<DiscsLab />);
    await setText(disc(2).getByLabelText(/^Mass/), "5");
    await setText(disc(1).getByLabelText(/^Velocity v_y/), "-0.5");
    await setText(field(/^Restitution e \(discs\)/), "0.5");
    await setText(field(/^Duration/), "6");
    await run();
    const calls = posts(fetchMock);
    expect(calls).toHaveLength(1);
    const call = calls[0]! as unknown[];
    expect(call[0]).toBe("/api/v1/physics/collisions/discs/simulate");
    expect((call[1] as RequestInit).method).toBe("POST");
    expect(JSON.parse(bodyOf(call))).toEqual({
      discs: [
        { mass: 1, radius: 0.5, x0: 1, y0: 2.5, vx0: 2, vy0: -0.5 },
        { mass: 5, radius: 0.5, x0: 4, y0: 2, vx0: 0, vy0: 0 },
      ],
      box_width: 8,
      box_height: 5,
      restitution: 0.5,
      wall_restitution: 1,
      duration: 6,
      max_events: 1000,
      n_samples: 401,
    });
  });

  it("shows the server's message when the request is refused", async () => {
    mockApi({ sim: { detail: "discs 1 and 2 must start apart (gap -0.2 m)" }, simStatus: 422 });
    render(<DiscsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/must start apart/);
    expect(screen.queryByText(/Run complete/)).not.toBeInTheDocument();
  });

  it("the stale note appears when a field is edited after a run, not before", async () => {
    mockApi();
    render(<DiscsLab />);
    await run();
    expect(screen.queryByText(STALE_INPUTS_NOTE)).not.toBeInTheDocument();
    await setText(disc(1).getByLabelText(/^Velocity vₓ/), "3");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });
});

describe("DiscsLab: the results of the 90 degree run (R2, worked in the header)", () => {
  it("the event table shows the pair, the impulse on disc 1 and the velocities after", async () => {
    mockApi();
    render(<DiscsLab />);
    await run();
    const table = region("Results").getByRole("table", { name: "Collisions" });
    const head = within(table)
      .getAllByRole("columnheader")
      .map((c) => c.textContent);
    expect(head).toEqual([
      "#",
      "t (s)",
      "Kind",
      "Disc",
      "Impulse (N s)",
      "ΔKE (J)",
      "Velocities after (m/s)",
    ]);
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(2); // the header and the one collision
    const cells = within(rows[1]!)
      .getAllByRole("cell")
      .map((c) => c.textContent);
    // t = 3/2 - sqrt(3)/4 = 1.0669873 (8 significant figures), the discs 1-2, the impulse on
    // disc 1 (-3/2, sqrt(3)/2 = 0.866025), dKE = 0, v' = (1/2, 0.866025), (3/2, -0.866025).
    expect(cells[0]).toBe("1");
    expect(cells[1]).toBe("1.0669873");
    expect(cells[2]).toBe("discs");
    expect(cells[3]).toBe("1-2");
    expect(cells[4]).toBe("(-1.5, 0.866025)");
    expect(cells[5]).toBe("0");
    expect(cells[6]).toBe("(0.5, 0.866025), (1.5, -0.866025)");
    expect(valueOf("Collisions (all kinds)")).toHaveTextContent("1");
    expect(valueOf("Momentum P₀ → P_end")).toHaveTextContent("(2, 0) → (2, 0) kg m/s");
    expect(valueOf("Kinetic energy KE₀ → KE_end")).toHaveTextContent("2 → 2 J");
    expect(valueOf("Final velocities")).toHaveTextContent("(0.5, 0.866025), (1.5, -0.866025) m/s");
  });

  it("shows the dot product and the angle between the final velocities: 0 and 90 degrees", async () => {
    mockApi();
    render(<DiscsLab />);
    await run();
    // sqrt(3)/2 squared is 0.75 up to one rounding, so the page may show a tiny number rather
    // than "0": it must be zero to rounding (a few units of 1e-16, here bounded by 1e-12).
    const dot = Number(
      (valueOf("Final v₁ · v₂") as HTMLElement).textContent!.replace(/ m²\/s²$/, ""),
    );
    expect(Math.abs(dot)).toBeLessThan(1e-12);
    // 90 degrees to 8 significant figures is "90" (the angle's rounding error is ~1e-14 degrees).
    expect(valueOf("Angle between the final velocities")).toHaveTextContent(/^90°$/);
  });

  it("shows no angle rows when a disc ends at rest or when there are not two discs", async () => {
    // Equal masses head-on, elastic: disc 1 stops (R1), so no angle is defined.
    const atRest = withFlags(
      {
        v_end: [
          [0, 0],
          [2, 0],
        ],
      } as Partial<DiscsResponse>,
      "r-rest",
    );
    mockApi({ sim: atRest });
    const first = render(<DiscsLab />);
    await run();
    expect(screen.queryByText("Angle between the final velocities")).not.toBeInTheDocument();
    expect(screen.queryByText("Final v₁ · v₂")).not.toBeInTheDocument();
    first.unmount();

    const three = withFlags(
      {
        discs: [...NINETY.discs, { ...DISC, x0: 6, y0: 1, vx0: 0, vy0: 0 }],
        v_end: [...NINETY.v_end, [0, 1]],
      } as Partial<DiscsResponse>,
      "r-three",
    );
    mockApi({ sim: three });
    render(<DiscsLab />);
    await run();
    expect(screen.queryByText("Angle between the final velocities")).not.toBeInTheDocument();
    expect(valueOf("Final velocities")).toHaveTextContent(/\), \(.*\), \(/);
  });

  it("names the wall for a wall event (one disc) and marks an event at the same instant", async () => {
    const wall = {
      t: 2,
      kind: "left",
      i: 0,
      j: null,
      impulse: [-1, 0],
      dke: 0,
      v_after: [
        [1, 0],
        [0, 0],
      ],
      momentum: [1, 0],
      simultaneous: true,
    };
    mockApi({
      sim: withFlags(
        {
          events: [...NINETY.events, wall],
          events_total: 2,
          wall_events: 1,
          simultaneous_events: 1,
        } as Partial<DiscsResponse>,
        "r-wall",
      ),
    });
    render(<DiscsLab />);
    await run();
    const rows = within(region("Results").getByRole("table", { name: "Collisions" })).getAllByRole(
      "row",
    );
    expect(rows).toHaveLength(3);
    expect(rows[1]).not.toHaveTextContent(/same instant/);
    const cells = within(rows[2]!)
      .getAllByRole("cell")
      .map((c) => c.textContent);
    expect(cells[2]).toBe("left wall (same instant)");
    expect(cells[3]).toBe("1");
    expect(valueOf("At the same instant as another")).toHaveTextContent("1");
    expect(valueOf("At the walls")).toHaveTextContent("1");
  });

  it("shows the four checks and the assumptions of the run", async () => {
    mockApi();
    render(<DiscsLab />);
    await run();
    for (const id of ["CD-C1", "CD-C2", "CD-C3", "CD-C4"]) {
      expect(region("Validation").getByTestId(`check-${id}`)).toHaveTextContent("Pass");
    }
    expect(region("Assumptions").getByText("Discs are rigid and smooth.")).toBeInTheDocument();
  });

  it("offers one CSV download per table: the collisions and the samples", async () => {
    mockApi();
    render(<DiscsLab />);
    await run();
    const group = within(screen.getByRole("group", { name: "Download as CSV" }));
    expect(group.getAllByRole("button")).toHaveLength(2);
    expect(group.getByRole("button", { name: /^Download collisions/ })).toBeInTheDocument();
    expect(
      group.getByRole("button", { name: /^Download centres and velocities/ }),
    ).toBeInTheDocument();
  });

  it("draws the scene of the run: the box, both discs and the collision total", async () => {
    mockApi();
    render(<DiscsLab />);
    await run();
    expect(screen.getByTestId("scene")).toBeInTheDocument();
    expect(screen.getByTestId("box")).toBeInTheDocument();
    expect(screen.getByTestId("disc-1")).toBeInTheDocument();
    expect(screen.getByTestId("disc-2")).toBeInTheDocument();
    expect(screen.queryByTestId("disc-3")).not.toBeInTheDocument();
    expect(screen.getByTestId("scene-caption")).toHaveTextContent("Collisions so far: 0 of 1");
  });
});

describe("DiscsLab: what the run says about itself (collapse, same instant, skipped frames)", () => {
  it("shows the collapse label only when collapse_flag is true", async () => {
    mockApi();
    const first = render(<DiscsLab />);
    await run();
    expect(screen.queryByTestId("collapse-label")).not.toBeInTheDocument();
    first.unmount();

    mockApi({ sim: withFlags({ collapse_flag: true, stopped_reason: "event_cap" }, "r-collapse") });
    render(<DiscsLab />);
    await run();
    expect(screen.getByTestId("collapse-label")).toHaveTextContent(/inelastic collapse/i);
    expect(screen.getByTestId("collapse-label")).toHaveTextContent(/heuristic/i);
    expect(valueOf("Stopped because")).toHaveTextContent(/event cap/i);
  });

  it("shows the simultaneous-events note, with the count, when the response carries it", async () => {
    // The text the backend writes (discs_model.py, notes) for 2 simultaneous collisions.
    const notes = [
      "2 collisions happened at the same instant as another; they were resolved one at a time " +
        "(pairs by disc number, then walls), which is a modelling rule.",
    ];
    mockApi({ sim: withFlags({ notes, simultaneous_events: 2 }, "r-simul") });
    render(<DiscsLab />);
    await run();
    expect(screen.getAllByTestId("run-note").map((n) => n.textContent)).toEqual(notes);
    expect(valueOf("At the same instant as another")).toHaveTextContent("2");
  });

  it("shows no note paragraphs when the response has none", async () => {
    mockApi();
    render(<DiscsLab />);
    await run();
    expect(screen.queryAllByTestId("run-note")).toHaveLength(0);
  });

  it("says in the scene caption that frames may skip collisions only when the response says so", async () => {
    mockApi();
    const first = render(<DiscsLab />);
    await run();
    expect(screen.getByTestId("scene-caption")).not.toHaveTextContent(/may skip collisions/);
    first.unmount();

    const notes = [
      "2500 collisions are more than the 2000 drawn frame by frame, so the animation and the " +
        "paths show the even grid only, and frames may skip collisions.",
    ];
    mockApi({
      sim: withFlags({ frames_skip_collisions: true, notes, events_total: 2500 }, "r-skip"),
    });
    render(<DiscsLab />);
    await run();
    expect(screen.getByTestId("scene-caption")).toHaveTextContent(/may skip collisions/);
    expect(screen.getAllByTestId("run-note")[0]).toHaveTextContent(/may skip collisions/);
    // Only one collision time is known (the table holds the first rows): "at least" is not said
    // until the frames pass it, and the total is the response's.
    expect(screen.getByTestId("scene-caption")).toHaveTextContent("of 2500");
  });
});

describe("DiscsLab: the presets", () => {
  it("shows one button per preset the server lists", async () => {
    mockApi({ presets: PRESETS });
    render(<DiscsLab />);
    expect(await screen.findByRole("button", { name: "ninety degrees" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "head on" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "wall bounce" })).toBeInTheDocument();
  });

  it("a preset button loads its request into the fields and shows its note, sending nothing", async () => {
    const fetchMock = mockApi({ presets: PRESETS });
    render(<DiscsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "head on" }));
    expect(disc(2).getByLabelText(/^Mass/)).toHaveValue("2");
    expect(disc(2).getByLabelText(/^Centre y₀/)).toHaveValue("2.5");
    expect(disc(2).getByLabelText(/^Velocity vₓ/)).toHaveValue("-1");
    expect(field(/^Restitution e \(discs\)/)).toHaveValue("0.8");
    expect(field(/^Duration/)).toHaveValue("6");
    expect(screen.getByText(PRESETS[1]!.note)).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("a preset with one disc drops the second row, and the next one with two brings it back", async () => {
    mockApi({ presets: PRESETS });
    render(<DiscsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "wall bounce" }));
    expect(screen.queryByRole("group", { name: "Disc 2" })).not.toBeInTheDocument();
    expect(disc(1).getByLabelText(/^Velocity v_y/)).toHaveValue("1");
    expect(field(/^Box width/)).toHaveValue("6");
    // A request without e says nothing, so the contract's default (1) comes back.
    expect(field(/^Restitution e \(discs\)/)).toHaveValue("1");
    await userEvent.click(screen.getByRole("button", { name: "head on" }));
    expect(screen.getByRole("group", { name: "Disc 2" })).toBeInTheDocument();
    expect(field(/^Box width/)).toHaveValue("8");
    expect(field(/^Restitution e \(discs\)/)).toHaveValue("0.8");
  });

  it("an edit after a preset removes the preset's note (it no longer describes the inputs)", async () => {
    mockApi({ presets: PRESETS });
    render(<DiscsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "ninety degrees" }));
    expect(screen.getByText(PRESETS[0]!.note)).toBeInTheDocument();
    await userEvent.type(disc(1).getByLabelText(/^Mass/), "5");
    expect(screen.queryByText(PRESETS[0]!.note)).not.toBeInTheDocument();
  });

  it("running after a preset sends that preset's request", async () => {
    const fetchMock = mockApi({ presets: PRESETS });
    render(<DiscsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "head on" }));
    await run();
    const sent = JSON.parse(bodyOf(posts(fetchMock)[0]!));
    expect(sent.discs).toEqual(PRESETS[1]!.request.discs);
    expect(sent.restitution).toBe(0.8);
    expect(sent.duration).toBe(6);
    expect(sent.box_width).toBe(8);
    expect(sent.max_events).toBe(1000);
  });
});

describe("DiscsLab: adding and removing discs (1 to 8)", () => {
  it("adds discs up to eight, then offers no more", async () => {
    mockApi();
    render(<DiscsLab />);
    for (let n = 3; n <= 8; n++) {
      await userEvent.click(screen.getByRole("button", { name: "Add a disc" }));
      expect(screen.getByRole("group", { name: `Disc ${n}` })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: "Add a disc" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Disc 9" })).not.toBeInTheDocument();
  });

  it("a new disc is a small disc at rest at the box's centre (the server checks the gaps)", async () => {
    mockApi();
    render(<DiscsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add a disc" }));
    // The box is 8 x 5 by default, so the centre is (4, 2.5); the radius must fit the contract.
    expect(disc(3).getByLabelText(/^Centre x₀/)).toHaveValue("4");
    expect(disc(3).getByLabelText(/^Centre y₀/)).toHaveValue("2.5");
    expect(disc(3).getByLabelText(/^Velocity vₓ/)).toHaveValue("0");
    expect(disc(3).getByLabelText(/^Velocity v_y/)).toHaveValue("0");
    expect(Number((disc(3).getByLabelText(/^Radius/) as HTMLInputElement).value)).toBeGreaterThan(
      0,
    );
  });

  it("sends all the discs, the first two untouched", async () => {
    const fetchMock = mockApi();
    render(<DiscsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add a disc" }));
    await run();
    const sent = JSON.parse(bodyOf(posts(fetchMock)[0]!));
    expect(sent.discs).toHaveLength(3);
    expect(sent.discs.slice(0, 2)).toEqual([
      { mass: 1, radius: 0.5, x0: 1, y0: 2.5, vx0: 2, vy0: 0 },
      { mass: 1, radius: 0.5, x0: 4, y0: 2, vx0: 0, vy0: 0 },
    ]);
  });

  it("removes a disc and renumbers the rest, and never lets the last one go", async () => {
    mockApi();
    render(<DiscsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Remove disc 1" }));
    // The old disc 2 (at x0 = 4) is now disc 1, and with one disc left there is no Remove.
    expect(screen.queryByRole("group", { name: "Disc 2" })).not.toBeInTheDocument();
    expect(disc(1).getByLabelText(/^Centre x₀/)).toHaveValue("4");
    expect(screen.queryByRole("button", { name: /^Remove disc/ })).not.toBeInTheDocument();
  });
});

describe("finalAngle (the page's check of the 90 degree rule)", () => {
  const ends = (...v: number[][]) => ({ v_end: v }) as unknown as DiscsResponse;

  it("is 0 and 90 degrees for perpendicular velocities (closed form: 1 * 0 + 0 * 2 = 0)", () => {
    const a = finalAngle(ends([1, 0], [0, 2]))!;
    expect(a.dot).toBe(0);
    expect(a.degrees).toBeCloseTo(90, 12);
  });

  it("gives 45 degrees for (3, 0) and (3, 3): dot = 9, cos = 9 / (3 * 3 sqrt 2) = 1 / sqrt 2", () => {
    const a = finalAngle(ends([3, 0], [3, 3]))!;
    expect(a.dot).toBe(9);
    // One acos and a product: rounding of a few ulps of 45 (about 1e-14); 1e-10 is safe.
    expect(Math.abs(a.degrees - 45)).toBeLessThan(1e-10);
  });

  it("gives 0 for parallel and 180 for opposite velocities, even if the cosine rounds past +-1", () => {
    expect(finalAngle(ends([0.1, 0.3], [0.2, 0.6]))!.degrees).toBeCloseTo(0, 5);
    expect(finalAngle(ends([1, 0], [-4, 0]))!.degrees).toBe(180);
  });

  it("is null when a disc is at rest (the angle is undefined) and for other than two discs", () => {
    expect(finalAngle(ends([0, 0], [1, 1]))).toBeNull();
    expect(finalAngle(ends([1, 0]))).toBeNull();
    expect(finalAngle(ends([1, 0], [0, 1], [1, 1]))).toBeNull();
  });
});

describe("CollisionsLab: the switch between the two views", () => {
  it("opens on the line view, with the switch showing it", () => {
    mockApi();
    render(<CollisionsLab />);
    expect(screen.getByRole("radiogroup", { name: "View" })).toBeInTheDocument();
    expect(radio("On a line")).toHaveAttribute("aria-checked", "true");
    expect(radio("Discs in a box")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("group", { name: "Block 1" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Disc 1" })).not.toBeInTheDocument();
  });

  it("clicking 'Discs in a box' shows the discs form and 'On a line' goes back", async () => {
    mockApi();
    render(<CollisionsLab />);
    await userEvent.click(radio("Discs in a box"));
    expect(radio("Discs in a box")).toHaveAttribute("aria-checked", "true");
    expect(radio("On a line")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("group", { name: "Disc 1" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Disc 2" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Block 1" })).not.toBeInTheDocument();
    expect(field(/^Box width/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Left wall/)).not.toBeInTheDocument();

    await userEvent.click(radio("On a line"));
    expect(radio("On a line")).toHaveAttribute("aria-checked", "true");
    expect(block(1).getByLabelText(/^Width/)).toHaveValue("1");
    expect(screen.queryByRole("group", { name: "Disc 1" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Box width/)).not.toBeInTheDocument();
    expect(field(/^Left wall/)).toHaveValue("");
  });

  it("is one tab stop, and the arrow keys move between the views (ARIA radio group)", async () => {
    mockApi();
    render(<CollisionsLab />);
    expect(radio("On a line")).toHaveAttribute("tabindex", "0");
    expect(radio("Discs in a box")).toHaveAttribute("tabindex", "-1");
    radio("On a line").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(radio("Discs in a box")).toHaveAttribute("aria-checked", "true");
    expect(radio("Discs in a box")).toHaveFocus();
    expect(screen.getByRole("group", { name: "Disc 1" })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowRight}"); // wraps round
    expect(radio("On a line")).toHaveAttribute("aria-checked", "true");
    expect(radio("On a line")).toHaveFocus();
  });

  it("switching views drops a pinned reference of the other view's model from the address", async () => {
    mockApi();
    window.history.replaceState(null, "", "/physics/collisions?ref=line-run&x=1");
    render(<CollisionsLab />);
    await userEvent.click(radio("Discs in a box"));
    expect(window.location.search).toBe("?x=1");
    window.history.replaceState(null, "", "/");
  });

  it("the discs view runs from the page: the request goes to the discs endpoint", async () => {
    const fetchMock = mockApi();
    render(<CollisionsLab />);
    await userEvent.click(radio("Discs in a box"));
    await run();
    expect(posts(fetchMock)).toHaveLength(1);
    expect(String(posts(fetchMock)[0]![0])).toBe("/api/v1/physics/collisions/discs/simulate");
    expect(screen.getByTestId("disc-1")).toBeInTheDocument();
    expect(screen.queryByTestId("block-1")).not.toBeInTheDocument();
  });

  it("each view lists its own presets", async () => {
    mockApi({ presets: PRESETS });
    render(<CollisionsLab />);
    // The line view's presets are [] in this mock, so no discs preset shows there.
    expect(screen.queryByRole("button", { name: "ninety degrees" })).not.toBeInTheDocument();
    await userEvent.click(radio("Discs in a box"));
    expect(await screen.findByRole("button", { name: "ninety degrees" })).toBeInTheDocument();
  });

  it("switching away from a view and back starts it afresh (the edit is gone)", async () => {
    mockApi();
    render(<CollisionsLab />);
    await userEvent.click(radio("Discs in a box"));
    await setText(field(/^Duration/), "9");
    expect(field(/^Duration/)).toHaveValue("9");
    await userEvent.click(radio("On a line"));
    await userEvent.click(radio("Discs in a box"));
    expect(field(/^Duration/)).toHaveValue("4");
  });
});

describe("CollisionsLab: reopening a saved run with ?run= picks the view from its model id", () => {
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
  const open = () => window.history.pushState({}, "", "/physics/collisions?run=0123456789abcdef");

  it("a discs run opens the discs view with its inputs, and runs nothing", async () => {
    // Values no preset uses; three discs, so the form must grow to fit them.
    const inputs = {
      discs: [
        { mass: 1.3, radius: 0.6, x0: 1.5, y0: 2.1, vx0: 2.3, vy0: 0.4 },
        { mass: 2.1, radius: 0.5, x0: 4.4, y0: 2.5, vx0: -0.7, vy0: 0.2 },
        { mass: 0.8, radius: 0.4, x0: 6.5, y0: 4.2, vx0: -1.1, vy0: -0.9 },
      ],
      box_width: 9.1,
      box_height: 6.3,
      restitution: 0.64,
      wall_restitution: 0.87,
      duration: 6,
      max_events: 300,
      n_samples: 47,
    };
    const fetchMock = mockApi({ experiment: record("physics.collisions.discs", inputs) });
    open();
    render(<CollisionsLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    expect(radio("Discs in a box")).toHaveAttribute("aria-checked", "true");
    expect(radio("On a line")).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("group", { name: "Block 1" })).not.toBeInTheDocument();
    inputs.discs.forEach((d, j) => {
      expect(disc(j + 1).getByLabelText(/^Mass/)).toHaveValue(String(d.mass));
      expect(disc(j + 1).getByLabelText(/^Radius/)).toHaveValue(String(d.radius));
      expect(disc(j + 1).getByLabelText(/^Centre x₀/)).toHaveValue(String(d.x0));
      expect(disc(j + 1).getByLabelText(/^Centre y₀/)).toHaveValue(String(d.y0));
      expect(disc(j + 1).getByLabelText(/^Velocity vₓ/)).toHaveValue(String(d.vx0));
      expect(disc(j + 1).getByLabelText(/^Velocity v_y/)).toHaveValue(String(d.vy0));
    });
    expect(screen.queryByRole("group", { name: "Disc 4" })).not.toBeInTheDocument();
    expect(field(/^Box width/)).toHaveValue("9.1");
    expect(field(/^Box height/)).toHaveValue("6.3");
    expect(field(/^Restitution e \(discs\)/)).toHaveValue("0.64");
    expect(field(/^Restitution e_w/)).toHaveValue("0.87");
    expect(field(/^Duration/)).toHaveValue("6");
    expect(field(/^Event cap/)).toHaveValue("300");
    expect(field(/^Samples/)).toHaveValue("47");
    expect(posts(fetchMock)).toHaveLength(0);
    // Pressing Run sends exactly the stored inputs.
    await run();
    expect(JSON.parse(bodyOf(posts(fetchMock)[0]!))).toEqual(inputs);
  });

  it("a line run opens the line view with its inputs", async () => {
    const inputs = {
      blocks: [
        { mass: 2.3, width: 1, x0: 0, v0: 3.7 },
        { mass: 1.7, width: 0.5, x0: 4.3, v0: -1 },
      ],
      left_wall: -1.5,
      right_wall: null,
      restitution: 0.35,
      wall_restitution: 1,
      duration: 3.5,
      max_events: 1000,
      n_samples: 53,
    };
    mockApi({ experiment: record("physics.collisions.line", inputs) });
    open();
    render(<CollisionsLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    expect(radio("On a line")).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByRole("group", { name: "Disc 1" })).not.toBeInTheDocument();
    expect(block(1).getByLabelText(/^Mass/)).toHaveValue("2.3");
    expect(block(1).getByLabelText(/^Velocity/)).toHaveValue("3.7");
    expect(block(2).getByLabelText(/^Left edge/)).toHaveValue("4.3");
    expect(field(/^Left wall/)).toHaveValue("-1.5");
    expect(field(/^Right wall/)).toHaveValue("");
    expect(field(/^Restitution e \(blocks\)/)).toHaveValue("0.35");
    expect(field(/^Samples/)).toHaveValue("53");
  });

  it("after a discs run is reopened, 'On a line' shows the line view with its defaults, not the discs' inputs", async () => {
    mockApi({
      experiment: record("physics.collisions.discs", {
        discs: [{ mass: 3, radius: 0.5, x0: 2, y0: 2, vx0: 1, vy0: 0 }],
        duration: 7,
      }),
    });
    open();
    render(<CollisionsLab />);
    await screen.findByText(/Loaded the inputs of run 01234567/);
    expect(field(/^Duration/)).toHaveValue("7");
    await userEvent.click(radio("On a line"));
    expect(block(1).getByLabelText(/^Mass/)).toHaveValue("1");
    expect(field(/^Duration/)).toHaveValue("10");
    expect(screen.queryByRole("group", { name: "Disc 1" })).not.toBeInTheDocument();
  });

  it("a run of another model is refused with a message, and the line view stays", async () => {
    mockApi({ experiment: record("physics.oscillator", {}) });
    open();
    render(<CollisionsLab />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/does not show/);
    expect(radio("On a line")).toHaveAttribute("aria-checked", "true");
  });
});
