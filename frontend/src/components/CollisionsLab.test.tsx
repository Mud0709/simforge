import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { LinePreset, LineResponse } from "@/lib/api/client";
import { CollisionsLab } from "./CollisionsLab";
import { STALE_INPUTS_NOTE } from "./Workspace";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// ---------------------------------------------------------------------------------------------
// Hand-made responses (shape fixtures). Every number is worked by hand from the inputs with the
// closed forms of docs/plans/ROADMAP_4_1_PLAN.md (R1: momentum kept, relative velocity reverses
// with factor e, dKE = -1/2 mu (1 - e^2) c^2 with mu = m1 m2 / (m1 + m2), c = closing speed);
// none is produced by the code under test.
//
// INELASTIC pair: m1 = 2, w1 = 1, x0 = 0, v1 = 3; m2 = 1, w2 = 0.5, x0 = 4, v2 = -1; e = 0.5.
//   gap = 4 - (0 + 1) = 3 m, c = v1 - v2 = 4 m/s, so the collision is at t = 3 / 4 = 0.75 s.
//   mu = 2/3, dKE = -1/2 (2/3)(1 - 0.25)(16) = -4 J.
//   P = 2(3) + 1(-1) = 5 kg m/s, M = 3: v1' = (5 + m2 e (v2 - v1)) / M = (5 - 2) / 3 = 1,
//   v2' = (5 + m1 e (v1 - v2)) / M = (5 + 4) / 3 = 3 (relative velocity 2 = e c, reversed).
//   Impulse on block 1: m1 (v1' - v1) = 2 (1 - 3) = -4 N s.
//   KE0 = 1/2 (2)(9) + 1/2 (1)(1) = 9.5 J; KE_end = 1/2 (2)(1) + 1/2 (1)(9) = 5.5 J (diff -4 J).
//   Positions: block 1 left edge at 0.75 is 3 (0.75) = 2.25; block 2 is 4 - 0.75 = 3.25
//   (the right edge of 1 is 3.25: touching). At T = 4: 2.25 + 1 (3.25) = 5.5 and 3.25 + 3 (3.25) = 13.
// EQUAL MASSES, elastic: m = 1 each, w = 1, x0 = 0 and 3, v = 2 and 0, T = 4: gap 2, c = 2, t = 1 s,
//   velocities exchange (R2): v' = (0, 2), dKE = 0, impulse on block 1 = 1 (0 - 2) = -2.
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
  width: "m",
  position: "m",
  velocity: "m/s",
  time: "s",
  impulse: "N s",
  momentum: "kg m/s",
  energy: "J",
};
const META = {
  run_id: "col-run-1",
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
const BASE = {
  model: {
    id: "physics.collisions.line",
    version: "1.0.0",
    name: "Collisions on a line (event-driven)",
    description: "",
  },
  left_wall: null,
  right_wall: null,
  wall_restitution: 1,
  max_events: 1000,
  n_samples: 3,
  units: UNITS,
  assumptions: [{ id: "rigid_blocks", statement: "Blocks are rigid." }],
  frames_skip_collisions: false,
  collapse_flag: false,
  notes: [] as string[],
  checks: [
    check("CL-C1", "Momentum bookkeeping", 0),
    check("CL-C2", "Energy bookkeeping", 0),
    check("CL-C3", "No overlap", 0),
    check("CL-C4", "Centre of mass", 0),
  ],
  metadata: META,
};

const INELASTIC = {
  ...BASE,
  blocks: [
    { mass: 2, width: 1, x0: 0, v0: 3 },
    { mass: 1, width: 0.5, x0: 4, v0: -1 },
  ],
  restitution: 0.5,
  duration: 4,
  events: [
    {
      t: 0.75,
      kind: "pair",
      i: 0,
      impulse: -4,
      dke: -4,
      v_after: [1, 3],
      momentum: 5,
      simultaneous: false,
    },
  ],
  events_total: 1,
  wall_events: 0,
  simultaneous_events: 0,
  stopped_reason: "no_more_events",
  t_end: 4,
  samples: {
    t: [0, 0.75, 4],
    x: [
      [0, 2.25, 5.5],
      [4, 3.25, 13],
    ],
    v: [
      [3, 1, 1],
      [-1, 3, 3],
    ],
  },
  p0: 5,
  p_end: 5,
  v_end: [1, 3],
  ke0: 9.5,
  ke_end: 5.5,
  wall_impulse_total: 0,
  dke_total: -4,
} as unknown as LineResponse;

const ELASTIC = {
  ...BASE,
  blocks: [
    { mass: 1, width: 1, x0: 0, v0: 2 },
    { mass: 1, width: 1, x0: 3, v0: 0 },
  ],
  restitution: 1,
  duration: 4,
  events: [
    {
      t: 1,
      kind: "pair",
      i: 0,
      impulse: -2,
      dke: 0,
      v_after: [0, 2],
      momentum: 2,
      simultaneous: false,
    },
  ],
  events_total: 1,
  wall_events: 0,
  simultaneous_events: 0,
  stopped_reason: "no_more_events",
  t_end: 4,
  samples: {
    t: [0, 1, 4],
    x: [
      [0, 2, 2],
      [3, 3, 9],
    ],
    v: [
      [2, 0, 0],
      [0, 2, 2],
    ],
  },
  p0: 2,
  p_end: 2,
  v_end: [0, 2],
  ke0: 2,
  ke_end: 2,
  wall_impulse_total: 0,
  dke_total: 0,
  metadata: { ...META, run_id: "col-run-2" },
} as unknown as LineResponse;

/** Shape fixtures only (the physics of a collapse is tested in the backend). */
const withFlags = (over: Partial<LineResponse>, runId: string): LineResponse =>
  ({ ...INELASTIC, ...over, metadata: { ...META, run_id: runId } }) as LineResponse;

const PRESETS: LinePreset[] = [
  {
    id: "inelastic_pair",
    note: "e = 0.5: kinetic energy is lost, momentum is kept.",
    request: {
      blocks: [
        { mass: 2, width: 1, x0: 0, v0: 3 },
        { mass: 1, width: 0.5, x0: 4, v0: -1 },
      ],
      restitution: 0.5,
      duration: 4,
    },
  },
  {
    id: "pi_billiard_100",
    note: "Galperin's billiard, 1 : 100.",
    request: {
      blocks: [
        { mass: 1, width: 1, x0: 2, v0: 0 },
        { mass: 100, width: 1, x0: 4, v0: -1 },
      ],
      left_wall: 0,
      duration: 20,
      max_events: 5000,
    },
  },
];

type Api = { presets?: LinePreset[]; sim?: unknown; simStatus?: number };

/** Routes the two endpoints the page uses: GET .../presets and POST .../simulate. */
function mockApi({ presets = [], sim = INELASTIC, simStatus = 200 }: Api = {}) {
  const fetchMock = vi.fn((url: string) => {
    const body = String(url).endsWith("/presets") ? presets : sim;
    const status = String(url).endsWith("/presets") ? 200 : simStatus;
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const region = (name: string) => within(screen.getByRole("region", { name }));
const block = (n: number) => within(screen.getByRole("group", { name: `Block ${n}` }));
const field = (label: RegExp) => screen.getByLabelText(label);
const bodyOf = (call: unknown[]) => ((call[1] ?? {}) as RequestInit).body as string;
const posts = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter((c) => String(c[0]).endsWith("/simulate"));

async function run() {
  await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
  await screen.findByText(/Run complete/);
}

async function setText(el: HTMLElement, text: string) {
  await userEvent.clear(el);
  await userEvent.type(el, text);
}

/** The value shown beside a Results label (the label is a <dt>, its value the next <dd>). */
const valueOf = (label: string) => region("Results").getByText(label).closest("dt")!.nextSibling;

afterEach(() => vi.unstubAllGlobals());

describe("CollisionsLab: the form", () => {
  it("starts with the contract's default request: two blocks, no walls, e = e_w = 1", () => {
    mockApi();
    render(<CollisionsLab />);
    // Defaults typed from _default_blocks and LineRequest in
    // backend/src/simforge/physics/collisions/schemas.py:27-53.
    const expected: [number, string, string, string, string][] = [
      [1, "1", "1", "0", "1"],
      [2, "3", "1", "3", "-1"],
    ];
    for (const [n, mass, width, x0, v0] of expected) {
      expect(block(n).getByLabelText(/^Mass/)).toHaveValue(mass);
      expect(block(n).getByLabelText(/^Width/)).toHaveValue(width);
      expect(block(n).getByLabelText(/^Left edge/)).toHaveValue(x0);
      expect(block(n).getByLabelText(/^Velocity/)).toHaveValue(v0);
    }
    expect(screen.queryByRole("group", { name: "Block 3" })).not.toBeInTheDocument();
    expect(field(/^Left wall/)).toHaveValue("");
    expect(field(/^Right wall/)).toHaveValue("");
    expect(field(/^Restitution e \(blocks\)/)).toHaveValue("1");
    expect(field(/^Restitution e_w/)).toHaveValue("1");
    expect(field(/^Duration/)).toHaveValue("10");
    expect(field(/^Event cap/)).toHaveValue("1000");
    expect(field(/^Samples/)).toHaveValue("401");
  });

  it("blocks invalid input without calling the simulate endpoint", async () => {
    const fetchMock = mockApi();
    render(<CollisionsLab />);
    await setText(field(/^Restitution e \(blocks\)/), "1.5");
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    // e is bounded to [0, 1] by the contract (schemas.py:44).
    expect(screen.getByText("Must be ≤ 1")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("rejects a wall that is not a number", async () => {
    mockApi();
    render(<CollisionsLab />);
    await setText(field(/^Left wall/), "abc");
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(screen.getByText("Must be a finite number")).toBeInTheDocument();
  });
});

describe("CollisionsLab: running", () => {
  it("submits the request built from the fields; empty walls are null", async () => {
    const fetchMock = mockApi();
    render(<CollisionsLab />);
    await setText(block(2).getByLabelText(/^Mass/), "5");
    await setText(field(/^Restitution e \(blocks\)/), "0.5");
    await setText(field(/^Duration/), "6");
    await run();
    const calls = posts(fetchMock);
    expect(calls).toHaveLength(1);
    const call = calls[0]! as unknown[];
    expect(call[0]).toBe("/api/v1/physics/collisions/line/simulate");
    expect((call[1] as RequestInit).method).toBe("POST");
    expect(JSON.parse(bodyOf(call))).toEqual({
      blocks: [
        { mass: 1, width: 1, x0: 0, v0: 1 },
        { mass: 5, width: 1, x0: 3, v0: -1 },
      ],
      left_wall: null,
      right_wall: null,
      restitution: 0.5,
      wall_restitution: 1,
      duration: 6,
      max_events: 1000,
      n_samples: 401,
    });
  });

  it("sends a typed wall as a number and the other, empty one as null", async () => {
    const fetchMock = mockApi();
    render(<CollisionsLab />);
    await setText(field(/^Left wall/), "-2");
    await run();
    const sent = JSON.parse(bodyOf(posts(fetchMock)[0]!));
    expect(sent.left_wall).toBe(-2);
    expect(sent.right_wall).toBeNull();
  });

  it("the event table shows the change in kinetic energy of the inelastic pair (-4 J)", async () => {
    mockApi({ sim: INELASTIC });
    render(<CollisionsLab />);
    await run();
    const table = region("Results").getByRole("table", { name: "Collisions" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(2); // the header and the one collision
    const cells = within(rows[1]!)
      .getAllByRole("cell")
      .map((c) => c.textContent);
    // #, t = 3/4 s, kind, blocks 1-2, impulse -4 N s, dKE = -1/2 mu (1 - e^2) c^2 = -4 J,
    // velocities after (1, 3) m/s: all worked by hand in the header comment.
    expect(cells[0]).toBe("1");
    expect(cells[1]).toBe("0.75");
    expect(cells[2]).toMatch(/blocks/);
    expect(cells[3]).toBe("1-2");
    expect(cells[4]).toBe("-4");
    expect(cells[5]).toBe("-4");
    expect(cells[6]).toBe("1, 3");
    expect(valueOf("Σ ΔKE of the collisions")).toHaveTextContent("-4 J");
    expect(valueOf("Kinetic energy KE₀ → KE_end")).toHaveTextContent("9.5 → 5.5 J");
    expect(valueOf("Momentum P₀ → P_end")).toHaveTextContent("5 → 5 kg m/s");
    expect(valueOf("Collisions (all kinds)")).toHaveTextContent("1");
    expect(valueOf("Final velocities")).toHaveTextContent("1, 3 m/s");
  });

  it("equal masses, elastic: the velocities are exchanged and the table shows dKE = 0", async () => {
    mockApi({ sim: ELASTIC });
    render(<CollisionsLab />);
    await run();
    const rows = within(region("Results").getByRole("table", { name: "Collisions" })).getAllByRole(
      "row",
    );
    const cells = within(rows[1]!)
      .getAllByRole("cell")
      .map((c) => c.textContent);
    expect(cells[1]).toBe("1");
    expect(cells[5]).toBe("0");
    expect(cells[6]).toBe("0, 2");
    expect(valueOf("Σ ΔKE of the collisions")).toHaveTextContent("0 J");
  });

  it("marks an event at the same instant as the previous one", async () => {
    const two = [
      ...(INELASTIC.events as LineResponse["events"]),
      { ...INELASTIC.events[0]!, simultaneous: true },
    ];
    mockApi({ sim: withFlags({ events: two, events_total: 2, simultaneous_events: 1 }, "r-sim") });
    render(<CollisionsLab />);
    await run();
    const rows = within(region("Results").getByRole("table", { name: "Collisions" })).getAllByRole(
      "row",
    );
    expect(rows).toHaveLength(3);
    expect(rows[1]).not.toHaveTextContent(/same instant/);
    expect(rows[2]).toHaveTextContent(/same instant/);
    expect(valueOf("At the same instant as another")).toHaveTextContent("1");
  });

  it("shows the collapse label only when collapse_flag is true", async () => {
    mockApi({ sim: INELASTIC });
    const first = render(<CollisionsLab />);
    await run();
    expect(screen.queryByTestId("collapse-label")).not.toBeInTheDocument();
    first.unmount();

    mockApi({
      sim: withFlags({ collapse_flag: true, stopped_reason: "event_cap" }, "r-collapse"),
    });
    render(<CollisionsLab />);
    await run();
    expect(screen.getByTestId("collapse-label")).toHaveTextContent(/inelastic collapse/i);
    expect(valueOf("Stopped because")).toHaveTextContent(/event cap/i);
  });

  it("says 'no further collisions are computed', not that the blocks move apart", async () => {
    // e = 0 runs end with the blocks moving together, so "move apart" would be false.
    mockApi({ sim: withFlags({ stopped_reason: "no_more_events" }, "r-stuck") });
    render(<CollisionsLab />);
    await run();
    expect(valueOf("Stopped because")).toHaveTextContent(/no further collisions are computed/);
    expect(valueOf("Stopped because")).not.toHaveTextContent(/apart/);
  });

  it("renders every note of the response, in order", async () => {
    const notes = [
      "2 collisions happened within the tolerance of the one before; their order is a convention.",
      "The frames are the even grid only and may skip collisions.",
    ];
    mockApi({ sim: withFlags({ notes }, "r-notes") });
    render(<CollisionsLab />);
    await run();
    expect(screen.getAllByTestId("run-note").map((n) => n.textContent)).toEqual(notes);
  });

  it("shows no note paragraphs when the response has none", async () => {
    mockApi({ sim: INELASTIC });
    render(<CollisionsLab />);
    await run();
    expect(screen.queryAllByTestId("run-note")).toHaveLength(0);
  });

  it("shows the four checks and the assumptions of the run", async () => {
    mockApi({ sim: INELASTIC });
    render(<CollisionsLab />);
    await run();
    for (const id of ["CL-C1", "CL-C2", "CL-C3", "CL-C4"]) {
      expect(region("Validation").getByTestId(`check-${id}`)).toHaveTextContent("Pass");
    }
    expect(region("Assumptions").getByText("Blocks are rigid.")).toBeInTheDocument();
  });

  it("offers one CSV download per table: the collisions and the samples", async () => {
    mockApi({ sim: INELASTIC });
    render(<CollisionsLab />);
    await run();
    const group = within(screen.getByRole("group", { name: "Download as CSV" }));
    expect(group.getAllByRole("button")).toHaveLength(2);
    expect(group.getByRole("button", { name: /^Download collisions/ })).toBeInTheDocument();
    expect(
      group.getByRole("button", { name: /^Download positions and velocities/ }),
    ).toBeInTheDocument();
  });

  it("shows the server's message when the request is refused", async () => {
    mockApi({ sim: { detail: "blocks 1 and 2 must start apart (gap -1 m)" }, simStatus: 422 });
    render(<CollisionsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run simulation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/must start apart/);
    expect(screen.queryByText(/Run complete/)).not.toBeInTheDocument();
  });
});

describe("CollisionsLab: the stale note", () => {
  it("appears when a field is edited after a run, not before", async () => {
    mockApi({ sim: INELASTIC });
    render(<CollisionsLab />);
    expect(screen.queryByText(STALE_INPUTS_NOTE)).not.toBeInTheDocument();
    await run();
    expect(screen.queryByText(STALE_INPUTS_NOTE)).not.toBeInTheDocument();
    await setText(field(/^Restitution e \(blocks\)/), "0.9");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });

  it("also appears when a block cell is edited", async () => {
    mockApi({ sim: INELASTIC });
    render(<CollisionsLab />);
    await run();
    await setText(block(1).getByLabelText(/^Velocity/), "2");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });
});

describe("CollisionsLab: the presets", () => {
  it("shows one button per preset the server lists", async () => {
    mockApi({ presets: PRESETS });
    render(<CollisionsLab />);
    expect(await screen.findByRole("button", { name: "inelastic pair" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "pi billiard, 1 : 100" })).toBeInTheDocument();
  });

  it("a preset button loads its request into the fields and shows its note, sending nothing", async () => {
    const fetchMock = mockApi({ presets: PRESETS });
    render(<CollisionsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "inelastic pair" }));
    expect(block(1).getByLabelText(/^Mass/)).toHaveValue("2");
    expect(block(1).getByLabelText(/^Velocity/)).toHaveValue("3");
    expect(block(2).getByLabelText(/^Mass/)).toHaveValue("1");
    expect(block(2).getByLabelText(/^Width/)).toHaveValue("0.5");
    expect(block(2).getByLabelText(/^Left edge/)).toHaveValue("4");
    expect(field(/^Restitution e \(blocks\)/)).toHaveValue("0.5");
    expect(field(/^Duration/)).toHaveValue("4");
    expect(screen.getByText(PRESETS[0]!.note)).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("an edit after a preset removes the preset's note (it no longer describes the inputs)", async () => {
    mockApi({ presets: PRESETS });
    render(<CollisionsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "inelastic pair" }));
    expect(screen.getByText(PRESETS[0]!.note)).toBeInTheDocument();
    await userEvent.type(block(1).getByLabelText(/^Mass/), "5");
    expect(screen.queryByText(PRESETS[0]!.note)).not.toBeInTheDocument();
  });

  it("a preset with a wall fills it, and a later one without a wall empties it", async () => {
    mockApi({ presets: PRESETS });
    render(<CollisionsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "pi billiard, 1 : 100" }));
    expect(field(/^Left wall/)).toHaveValue("0");
    expect(field(/^Event cap/)).toHaveValue("5000");
    expect(block(2).getByLabelText(/^Mass/)).toHaveValue("100");
    await userEvent.click(screen.getByRole("button", { name: "inelastic pair" }));
    expect(field(/^Left wall/)).toHaveValue("");
    expect(field(/^Event cap/)).toHaveValue("1000"); // the contract's default again
  });

  it("running after a preset sends that preset's request", async () => {
    const fetchMock = mockApi({ presets: PRESETS });
    render(<CollisionsLab />);
    await userEvent.click(await screen.findByRole("button", { name: "pi billiard, 1 : 100" }));
    await run();
    const sent = JSON.parse(bodyOf(posts(fetchMock)[0]!));
    expect(sent.left_wall).toBe(0);
    expect(sent.right_wall).toBeNull();
    expect(sent.blocks).toEqual(PRESETS[1]!.request.blocks);
    expect(sent.max_events).toBe(5000);
    expect(sent.duration).toBe(20);
  });
});

describe("CollisionsLab: adding and removing blocks (1 to 4)", () => {
  it("adds blocks up to four, then offers no more", async () => {
    mockApi();
    render(<CollisionsLab />);
    const add = () => screen.getByRole("button", { name: "Add a block" });
    await userEvent.click(add());
    expect(screen.getByRole("group", { name: "Block 3" })).toBeInTheDocument();
    await userEvent.click(add());
    expect(screen.getByRole("group", { name: "Block 4" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a block" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Block 5" })).not.toBeInTheDocument();
  });

  it("a new block starts clear of its left neighbour (the server refuses gap <= 0)", async () => {
    mockApi();
    render(<CollisionsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add a block" }));
    const num = (n: number, label: RegExp) =>
      Number((block(n).getByLabelText(label) as HTMLInputElement).value);
    // Block 2 ends at 3 + 1 = 4 (defaults); the new block must start to the right of that.
    expect(num(3, /^Left edge/)).toBeGreaterThan(num(2, /^Left edge/) + num(2, /^Width/));
    expect(num(3, /^Mass/)).toBeGreaterThan(0);
    expect(num(3, /^Width/)).toBeGreaterThan(0);
  });

  it("sends all four blocks once four are present", async () => {
    const fetchMock = mockApi();
    render(<CollisionsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add a block" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a block" }));
    await run();
    const sent = JSON.parse(bodyOf(posts(fetchMock)[0]!));
    expect(sent.blocks).toHaveLength(4);
    // The first two are untouched.
    expect(sent.blocks.slice(0, 2)).toEqual([
      { mass: 1, width: 1, x0: 0, v0: 1 },
      { mass: 3, width: 1, x0: 3, v0: -1 },
    ]);
  });

  it("removes a block, renumbers the rest and offers Add again", async () => {
    mockApi();
    render(<CollisionsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add a block" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a block" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove block 1" }));
    expect(screen.queryByRole("group", { name: "Block 4" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a block" })).toBeInTheDocument();
    // The old block 2 (mass 3) is now block 1.
    expect(block(1).getByLabelText(/^Mass/)).toHaveValue("3");
    expect(block(1).getByLabelText(/^Left edge/)).toHaveValue("3");
  });

  it("never lets the last block be removed (the contract needs 1 to 4)", async () => {
    mockApi();
    render(<CollisionsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Remove block 2" }));
    expect(screen.queryByRole("group", { name: "Block 2" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove block/ })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Block 1" })).toBeInTheDocument();
  });
});

describe("CollisionsLab: the animation", () => {
  it("draws the scene of the run with the response's walls and its collision total", async () => {
    mockApi({ sim: withFlags({ left_wall: -1 }, "r-scene") });
    render(<CollisionsLab />);
    await run();
    expect(screen.getByTestId("scene")).toBeInTheDocument();
    expect(screen.getByTestId("left-wall")).toBeInTheDocument();
    expect(screen.queryByTestId("right-wall")).not.toBeInTheDocument();
    expect(screen.getByTestId("scene-caption")).toHaveTextContent("Collisions so far: 0 of 1");
  });
});
