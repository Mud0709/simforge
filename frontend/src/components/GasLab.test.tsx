import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { GasPreset, GasResponse } from "@/lib/api/client";
import { GasLab } from "./GasLab";

// Plotly needs a real browser; the E2E test draws the charts. The stand-in keeps each chart's
// title, so a test can say which charts are on the page.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// ---------------------------------------------------------------------------------------------
// Hand-made responses (shape fixtures, not output of the code under test). The numbers are chosen
// by hand so that every displayed value can be read off this header:
//   N = 4 discs in two species of 2: helium-like (4.002602 u = 6.6464e-27 kg) and argon-like
//   (39.948 u = 6.6335e-26 kg), R = 1.88e-10 m, a 2e-9 m square box. 1 u = 1.6605390666e-27 kg.
//   Z = 1.2345 +/- 0.034, virial 1.2, Henderson 1.3 (shape values, not physical results).
//   Temperatures 301.5 K and 298.25 K; KS: D = 0.05, p = 0.7 and D = 0.1, p = 0.4.
// ---------------------------------------------------------------------------------------------
const M_HE = 6.6464e-27;
const M_AR = 6.6335e-26;
const META = {
  run_id: "gas-run-1",
  created_at: "2026-01-01T00:00:00Z",
  input_hash: "d".repeat(64),
  simforge_version: "0.1.0",
  python_version: "3.12",
  numpy_version: "2",
  scipy_version: "1",
  platform: "test",
  elapsed_ms: 1,
  experiment_saved: true,
};
const check = (id: string, label: string, kind: string, passed: boolean | null) => ({
  id,
  label,
  value: 1e-14,
  threshold: 1e-9,
  passed,
  kind,
  note: `${label} note`,
});
const CHECKS = [
  check("G1", "Energy conserved", "exact_identity", true),
  check("G2", "No overlaps", "exact_identity", true),
  check("G3", "Momentum at each collision", "exact_identity", true),
  check("G4", "Speeds follow the exact law (species 1)", "statistical_test", true),
  check("G5", "Speeds follow the exact law (species 2)", "statistical_test", true),
  check("G6", "Species temperatures agree", "statistical_test", null),
];
const EDGES = [0, 100, 200, 300, 400];
const hist = (counts: number[]) => ({
  edges: EDGES,
  counts,
  finite_n: [10, 20, 15, 5],
  maxwell_boltzmann: [11, 19, 14, 6],
});

const GAS: GasResponse = {
  model: { id: "physics.kinetic.gas", version: "1.0.0", name: "Hard-disc gas", description: "" },
  n: 4,
  species: [
    { count: 2, mass: M_HE },
    { count: 2, mass: M_AR },
  ],
  radius: 1.88e-10,
  box_width: 2e-9,
  box_height: 2e-9,
  temperature: 300,
  start: "maxwell_boltzmann",
  seed: 1,
  max_events: 10000,
  area: 2.637376e-18,
  perimeter: 6.496e-9,
  eta: 0.1684,
  temperature_measured: 300,
  events: 12345,
  pair_events: 6789,
  simultaneous_events: 0,
  pair_collisions_per_disc: 3394.5,
  equilibrated: true,
  t_equilibrated: 1.5e-9,
  t_end: 2.5e-8,
  ke0: 2.5e-20,
  ke_end: 2.5e-20,
  z: 1.2345,
  z_se: 0.034,
  z_virial: 1.2,
  z_henderson: 1.3,
  species_results: [
    {
      count: 2,
      mass: M_HE,
      temperature: 301.5,
      speed_samples: 50,
      ks_statistic: 0.05,
      ks_pvalue: 0.7,
    },
    {
      count: 2,
      mass: M_AR,
      temperature: 298.25,
      speed_samples: 60,
      ks_statistic: 0.1,
      ks_pvalue: 0.4,
    },
  ],
  blocks: {
    t_start: [1.5e-9, 9e-9, 1.7e-8],
    t_end: [9e-9, 1.7e-8, 2.5e-8],
    z: [1.2, 1.25, 1.2535],
    temperature: [
      [300, 301.5, 303],
      [299, 298, 297.75],
    ],
  },
  histograms: [hist([9, 21, 16, 4]), hist([11, 18, 13, 8])],
  frames: {
    t: [0, 2.5e-8],
    x: [
      [3e-10, 7e-10, 1.1e-9, 1.6e-9],
      [4e-10, 1.2e-9, 5e-10, 1.5e-9],
    ],
    y: [
      [3e-10, 1.4e-9, 8e-10, 1.7e-9],
      [1.9e-9, 3e-10, 1.2e-9, 6e-10],
    ],
    species: [0, 0, 1, 1],
  },
  frames_skip_collisions: true,
  checks: CHECKS,
  assumptions: [{ id: "hard_discs", statement: "Discs are rigid, smooth and elastic." }],
  notes: ["Statistics start once every disc has had 10 collisions."],
  units: { time: "s", energy: "J", speed: "m/s", temperature: "K", z: "" },
  metadata: META,
} as unknown as GasResponse;

/** One species: the same response with its second species and histogram dropped. */
const ONE_SPECIES: GasResponse = {
  ...GAS,
  n: 2,
  species: [GAS.species[0]!],
  species_results: [GAS.species_results[0]!],
  blocks: { ...GAS.blocks, temperature: [GAS.blocks.temperature[0]!] },
  histograms: [GAS.histograms[0]!],
  frames: {
    ...GAS.frames,
    x: GAS.frames.x.map((f) => f.slice(0, 2)),
    y: GAS.frames.y.map((f) => f.slice(0, 2)),
    species: [0, 0],
  },
};

/** Too few collisions: the server leaves every statistic null and sends no histogram or block. */
const NOT_EQUILIBRATED: GasResponse = {
  ...GAS,
  equilibrated: false,
  t_equilibrated: null,
  z: null,
  z_se: null,
  species_results: GAS.species_results.map((s) => ({
    ...s,
    temperature: null,
    ks_statistic: null,
    ks_pvalue: null,
    speed_samples: 0,
  })),
  blocks: { t_start: [], t_end: [], z: [], temperature: [[], []] },
  histograms: [],
};

const PRESETS: GasPreset[] = [
  {
    id: "dense_fluid",
    note: "80 discs at packing fraction 0.3.",
    request: {
      species: [{ count: 80, mass: M_AR }],
      radius: 1.88e-10,
      box_width: 1.5e-8,
      box_height: 1.5e-8,
      temperature: 300,
      start: "maxwell_boltzmann",
      seed: 2,
      max_events: 75000,
    },
  },
  {
    id: "he_ar_mixture",
    note: "10 helium-like and 10 argon-like discs.",
    request: {
      species: [
        { count: 20, mass: M_HE },
        { count: 20, mass: M_AR },
      ],
      radius: 1.88e-10,
      box_width: 1e-8,
      box_height: 1e-8,
      temperature: 350,
      start: "equal_speeds",
      seed: 3,
      max_events: 150000,
    },
  },
] as unknown as GasPreset[];

type Api = { presets?: GasPreset[]; sim?: unknown; simStatus?: number; experiment?: unknown };

function mockApi({ presets = [], sim = GAS, simStatus = 200, experiment }: Api = {}) {
  const json = (body: unknown, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string) => {
    const u = String(url);
    if (u.endsWith("/gas/presets")) return json(presets);
    if (u.endsWith("/gas/simulate")) return json(sim, simStatus);
    if (/\/experiments\/[^/?]+$/.test(u) && experiment !== undefined) return json(experiment);
    return json({ detail: `unexpected ${u}` }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const region = (name: string) => within(screen.getByRole("region", { name }));
const species = (n: number) => within(screen.getByRole("group", { name: `Species ${n}` }));
const field = (label: RegExp) => screen.getByLabelText(label);
const bodyOf = (call: unknown[]) => ((call[1] ?? {}) as RequestInit).body as string;
const posts = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter((c) => String(c[0]).endsWith("/simulate"));
const runButton = () => screen.getByRole("button", { name: "Run simulation" });

async function run() {
  await userEvent.click(runButton());
  await screen.findByText(/Run complete/);
}
/** Chooses the unit a box is shown in. */
const setUnit = (label: string, unit: string) =>
  userEvent.selectOptions(screen.getByLabelText(`Unit: ${label}`), unit);

async function setText(el: HTMLElement, text: string) {
  await userEvent.clear(el);
  await userEvent.type(el, text);
}
/** The Results table row whose first cell starts with `label`. */
const row = (label: RegExp) =>
  region("Results")
    .getAllByRole("row")
    .find((r) => label.test(within(r).queryAllByRole("rowheader")[0]?.textContent ?? ""))!;

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("GasLab: the form", () => {
  it("starts with the contract's defaults: argon, 40 discs, R = 1.88e-10 m, T = 300 K", () => {
    mockApi();
    render(<GasLab />);
    // Defaults typed from GasRequest in backend/src/simforge/physics/kinetic/gas_schemas.py:
    // radius R_MODEL = 1.88e-10, temperature 300, seed 1, max_events 150000, one species of 40
    // argon-like discs (39.948 u) and a square box of 114 R = 2.1432e-8 m.
    expect(species(1).getByLabelText(/^Number of discs/)).toHaveValue("40");
    // Argon's atomic mass.
    expect(species(1).getByLabelText(/^Mass/)).toHaveValue("39.948");
    expect(field(/^Disc radius R/)).toHaveValue("0.188");
    expect(field(/^Box width/)).toHaveValue("21.432");
    expect(field(/^Box height/)).toHaveValue("21.432");
    expect(field(/^Starting temperature/)).toHaveValue("300");
    expect(field(/^Random seed/)).toHaveValue("1");
    expect(field(/^Events/)).toHaveValue("150000");
    expect(screen.getByLabelText(/^Starting speeds/)).toHaveValue("maxwell_boltzmann");
    expect(screen.queryByRole("group", { name: "Species 2" })).not.toBeInTheDocument();
  });

  it("lists the server's presets; one fills the form and shows its note, sending nothing", async () => {
    const fetchMock = mockApi({ presets: PRESETS });
    render(<GasLab />);
    await userEvent.click(await screen.findByRole("button", { name: "helium and argon" }));
    expect(screen.getByText(PRESETS[1]!.note)).toBeInTheDocument();
    expect(species(1).getByLabelText(/^Number of discs/)).toHaveValue("20");
    expect(species(2).getByLabelText(/^Number of discs/)).toHaveValue("20");
    // 6.6464e-27 / 1.6605390666e-27
    expect(species(1).getByLabelText(/^Mass/)).toHaveValue("4.00256");
    expect(field(/^Box width/)).toHaveValue("10");
    expect(field(/^Starting temperature/)).toHaveValue("350");
    expect(screen.getByLabelText(/^Starting speeds/)).toHaveValue("equal_speeds");
    expect(posts(fetchMock)).toHaveLength(0);
    // The other preset has one species: the second row goes away.
    await userEvent.click(screen.getByRole("button", { name: "dense fluid" }));
    expect(screen.queryByRole("group", { name: "Species 2" })).not.toBeInTheDocument();
    expect(species(1).getByLabelText(/^Number of discs/)).toHaveValue("80");
    expect(field(/^Events/)).toHaveValue("75000");
  });

  it("an edit after a preset removes the preset's note", async () => {
    mockApi({ presets: PRESETS });
    render(<GasLab />);
    await userEvent.click(await screen.findByRole("button", { name: "dense fluid" }));
    expect(screen.getByText(PRESETS[0]!.note)).toBeInTheDocument();
    await userEvent.type(field(/^Random seed/), "7");
    expect(screen.queryByText(PRESETS[0]!.note)).not.toBeInTheDocument();
  });
});

describe("GasLab: running", () => {
  it("sends the request built from the form: e-notation parsed, species list, start", async () => {
    const fetchMock = mockApi();
    render(<GasLab />);
    await setText(species(1).getByLabelText(/^Number of discs/), "30");
    await setUnit("Mass of one disc", "kg");
    await setText(species(1).getByLabelText(/^Mass/), "6.6e-26");
    await setText(field(/^Disc radius R/), "0.2");
    await setText(field(/^Box width/), "12");
    await setText(field(/^Box height/), "14");
    await setText(field(/^Starting temperature/), "250");
    await setText(field(/^Random seed/), "9");
    await setText(field(/^Events/), "20000");
    await userEvent.selectOptions(screen.getByLabelText(/^Starting speeds/), "equal_speeds");
    await run();
    const calls = posts(fetchMock);
    expect(calls).toHaveLength(1);
    const call = calls[0]! as unknown[];
    expect(call[0]).toBe("/api/v1/physics/kinetic/gas/simulate");
    expect((call[1] as RequestInit).method).toBe("POST");
    // Numbers in SI units, whatever the boxes show: 0.2 nm is 2e-10 m.
    expect(JSON.parse(bodyOf(call))).toEqual({
      species: [{ count: 30, mass: 6.6e-26 }],
      radius: 2e-10,
      box_width: 1.2e-8,
      box_height: 1.4e-8,
      temperature: 250,
      start: "equal_speeds",
      seed: 9,
      max_events: 20000,
    });
  });

  it("sends both species of a two-species run, in order", async () => {
    const fetchMock = mockApi({ presets: PRESETS });
    render(<GasLab />);
    await userEvent.click(await screen.findByRole("button", { name: "helium and argon" }));
    await run();
    const sent = JSON.parse(bodyOf(posts(fetchMock)[0]!));
    expect(sent.species).toEqual([
      { count: 20, mass: M_HE },
      { count: 20, mass: M_AR },
    ]);
    expect(sent.start).toBe("equal_speeds");
    expect(sent.max_events).toBe(150000);
  });

  it("shows the server's message in an alert when the request is refused", async () => {
    mockApi({
      sim: { detail: "the packing fraction η′ = N π R²/A′ is 0.5: keep it between 0.001 and 0.4" },
      simStatus: 422,
    });
    render(<GasLab />);
    await userEvent.click(runButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(/packing fraction/);
    expect(screen.queryByText(/Run complete/)).not.toBeInTheDocument();
  });
});

describe("GasLab: client validation and the species rows", () => {
  it("blocks a count of 0 (the contract's minimum is 1) without calling the server", async () => {
    const fetchMock = mockApi();
    render(<GasLab />);
    await setText(species(1).getByLabelText(/^Number of discs/), "0");
    await userEvent.click(runButton());
    expect(screen.getByText("Must be ≥ 1")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("blocks a non-integer count", async () => {
    const fetchMock = mockApi();
    render(<GasLab />);
    await setText(species(1).getByLabelText(/^Number of discs/), "2.5");
    await userEvent.click(runButton());
    expect(screen.getByText("Must be a whole number")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("blocks a mass outside [1e-27, 1e-20] kg (a mass typed in grams is the usual slip)", async () => {
    const fetchMock = mockApi();
    render(<GasLab />);
    await setUnit("Mass of one disc", "kg");
    await setText(species(1).getByLabelText(/^Mass/), "1e-30");
    await userEvent.click(runButton());
    expect(screen.getByText(/^Must be ≥ /)).toBeInTheDocument();
    await setText(species(1).getByLabelText(/^Mass/), "1e-19");
    await userEvent.click(runButton());
    expect(screen.getByText(/^Must be ≤ /)).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("blocks a radius of 0 and a temperature of 0 (bounds 1e-11 m and 1 K)", async () => {
    const fetchMock = mockApi();
    render(<GasLab />);
    await setText(field(/^Disc radius R/), "0");
    await setText(field(/^Starting temperature/), "0");
    await userEvent.click(runButton());
    expect(screen.getAllByText(/^Must be ≥ /).length).toBeGreaterThanOrEqual(2);
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("allows a second species, removes it again, and offers no third", async () => {
    mockApi();
    render(<GasLab />);
    expect(screen.queryByRole("button", { name: /^Remove species/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add a second species" }));
    expect(screen.getByRole("group", { name: "Species 2" })).toBeInTheDocument();
    // At most two species (plan D4): the add button is gone and there is no third row.
    expect(screen.queryByRole("button", { name: "Add a second species" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Species 3" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove species 2" }));
    expect(screen.queryByRole("group", { name: "Species 2" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a second species" })).toBeInTheDocument();
  });

  it("removing species 1 renumbers the other as species 1", async () => {
    mockApi({ presets: PRESETS });
    render(<GasLab />);
    await userEvent.click(await screen.findByRole("button", { name: "helium and argon" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove species 1" }));
    expect(screen.queryByRole("group", { name: "Species 2" })).not.toBeInTheDocument();
    // The old species 2 is the argon-like one.
    // 6.6335e-26 / 1.6605390666e-27
    expect(species(1).getByLabelText(/^Mass/)).toHaveValue("39.9479");
  });

  it("the added species sends two entries", async () => {
    const fetchMock = mockApi();
    render(<GasLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add a second species" }));
    await run();
    const sent = JSON.parse(bodyOf(posts(fetchMock)[0]!));
    expect(sent.species).toHaveLength(2);
    expect(sent.species[0].count).toBe(40);
  });
});

describe("GasLab: the results of a two-species run", () => {
  it("every statistical row says how it was obtained", async () => {
    mockApi();
    render(<GasLab />);
    await run();
    // Z: a time average with its standard error, 1.2345 +/- 0.034 (fixture header).
    const z = row(/^Compressibility factor Z$/);
    expect(z).toHaveTextContent("1.2345 ± 0.034");
    expect(z).toHaveTextContent(/time average/);
    expect(z).toHaveTextContent(/standard error/);
    // Both references are approximations, not results of the run.
    const virial = row(/^Z, virial/);
    expect(virial).toHaveTextContent("1.2");
    expect(virial).toHaveTextContent(/approximate reference/);
    const hend = row(/^Z, Henderson/);
    expect(hend).toHaveTextContent("1.3");
    expect(hend).toHaveTextContent(/approximate reference/);
    // Temperatures: observed time averages.
    expect(row(/^Temperature, Species 1/)).toHaveTextContent("301.5 K");
    expect(row(/^Temperature, Species 1/)).toHaveTextContent(/time average/);
    expect(row(/^Temperature, Species 2/)).toHaveTextContent("298.25 K");
    // KS: a statistical test, with its alpha: 0.0005 for each of two species (a Bonferroni split
    // of 0.001, as the backend's G4 and G5).
    for (const [k, d, p, n] of [
      [1, "0.05", "0.7", 50],
      [2, "0.1", "0.4", 60],
    ] as const) {
      const ks = row(new RegExp(`^Speed test, Species ${k}`));
      expect(ks).toHaveTextContent(`D = ${d}, p = ${p} (${n} samples)`);
      expect(ks).toHaveTextContent(/statistical test/);
      expect(ks).toHaveTextContent(/α = 0\.0005 per species/);
    }
  });

  it("the species are named by count and mass in u", async () => {
    mockApi();
    render(<GasLab />);
    await run();
    // 6.6464e-27 / 1.6605390666e-27 = 4.0026 u and 6.6335e-26 / 1.6605390666e-27 = 39.948 u.
    expect(row(/^Temperature, Species 1/)).toHaveTextContent("Species 1 (2 discs, 4.003 u)");
    expect(row(/^Temperature, Species 2/)).toHaveTextContent("Species 2 (2 discs, 39.95 u)");
  });

  it("a one-species run tests at alpha = 0.001", async () => {
    mockApi({ sim: ONE_SPECIES });
    render(<GasLab />);
    await run();
    const ks = row(/^Speed test, Species 1/);
    expect(ks).toHaveTextContent(/α = 0\.001/);
    expect(ks).not.toHaveTextContent(/0\.0005/);
    expect(screen.queryByText(/Speed test, Species 2/)).not.toBeInTheDocument();
  });

  it("draws one histogram per species, Z and the temperatures", async () => {
    mockApi();
    render(<GasLab />);
    await run();
    const charts = region("Visualisation")
      .getAllByRole("img")
      .map((e) => e.getAttribute("aria-label"));
    expect(charts.filter((c) => c?.startsWith("Speeds of Species"))).toHaveLength(2);
    expect(charts.some((c) => c?.startsWith("Compressibility factor Z"))).toBe(true);
    expect(charts.some((c) => c?.startsWith("Temperature of each species"))).toBe(true);
  });

  it("the checks G1 to G6 and the run record are shown under Validation", async () => {
    mockApi();
    render(<GasLab />);
    await run();
    for (const id of ["G1", "G2", "G3", "G4", "G5", "G6"])
      expect(screen.getByTestId(`check-${id}`)).toBeInTheDocument();
    expect(region("Validation").getByText("gas-run-1")).toBeInTheDocument();
  });

  it("offers the summary as a CSV download, and the blocks and each histogram", async () => {
    mockApi();
    render(<GasLab />);
    await run();
    const group = region("Results").getByRole("group", { name: "Download as CSV" });
    const names = within(group)
      .getAllByRole("button")
      .map((b) => b.textContent ?? "");
    expect(names).toHaveLength(4); // summary, blocks, histogram of species 1 and of species 2
    expect(names[0]).toMatch(/^Download run summary/);
    expect(names.every((n) => /\(CSV\)$/.test(n))).toBe(true);
  });
});

describe("GasLab: a run that did not equilibrate", () => {
  it("says so, draws no chart, and marks the summary as neither a pass nor a fail", async () => {
    mockApi({ sim: NOT_EQUILIBRATED });
    render(<GasLab />);
    await run();
    expect(screen.getByTestId("not-equilibrated")).toHaveTextContent(/Not equilibrated/);
    expect(region("Visualisation").queryByRole("img", { name: /Speeds of/ })).toBeNull();
    expect(region("Visualisation").queryByRole("img", { name: /Compressibility/ })).toBeNull();
    expect(screen.getByTestId("not-equilibrated-summary")).toHaveTextContent(
      /neither a pass nor a fail/,
    );
    expect(row(/^Equilibrated$/)).toHaveTextContent("no (not equilibrated)");
    // Null statistics show as a dash, not as a number or a zero.
    expect(row(/^Compressibility factor Z$/)).toHaveTextContent("—");
    expect(row(/^Temperature, Species 1/)).toHaveTextContent("—");
    expect(row(/^Speed test, Species 1/)).toHaveTextContent("no test");
  });

  it("the equilibrated run shows neither message", async () => {
    mockApi();
    render(<GasLab />);
    await run();
    expect(screen.queryByTestId("not-equilibrated")).not.toBeInTheDocument();
    expect(screen.queryByTestId("not-equilibrated-summary")).not.toBeInTheDocument();
  });
});

describe("GasLab: more discs than the usual number of events leaves room for", () => {
  // By hand, in units of R: the centres reach 112 x 112. 200 discs: packing 200π/12544 = 0.050088,
  // r = 1.3 √(200 × 0.050088) = 4.1146, cost 20 + 200 (1 + r/(1 + r)) = 380.90 an event, and
  // 12 900 000 / 380.90 = 33 867. For 45 discs the cost is 86.633, so 148 904.
  it("lowers the events to fit, says so, and gives them back", async () => {
    mockApi();
    render(<GasLab />);
    const count = species(1).getByLabelText(/^Number of discs/);
    fireEvent.change(count, { target: { value: "200" } });
    expect(field(/^Events/)).toHaveValue("33800");
    expect(screen.getByText(/Events went down from 150,000 to 33,800/)).toBeVisible();
    fireEvent.change(count, { target: { value: "45" } });
    expect(field(/^Events/)).toHaveValue("148900");
    fireEvent.change(count, { target: { value: "40" } });
    expect(field(/^Events/)).toHaveValue("150000");
    expect(screen.queryByText(/Events went down/)).not.toBeInTheDocument();
  });

  it("leaves a number of events that someone types alone", () => {
    mockApi();
    render(<GasLab />);
    fireEvent.change(species(1).getByLabelText(/^Number of discs/), { target: { value: "200" } });
    fireEvent.change(field(/^Events/), { target: { value: "500000" } });
    expect(field(/^Events/)).toHaveValue("500000");
  });
});

describe("GasLab: the animation", () => {
  it("draws one circle per disc from the frames, coloured by species, and says frames skip collisions", async () => {
    mockApi();
    render(<GasLab />);
    await run();
    const discs = screen.getAllByTestId("gas-disc");
    expect(discs).toHaveLength(4);
    expect(discs.map((d) => d.getAttribute("data-species"))).toEqual(["0", "0", "1", "1"]);
    // Frame 1 positions are those of GAS.frames.x[0], y[0] (metres, as attributes).
    expect(discs.map((d) => Number(d.getAttribute("data-x")))).toEqual([
      3e-10, 7e-10, 1.1e-9, 1.6e-9,
    ]);
    expect(discs.map((d) => Number(d.getAttribute("data-y")))).toEqual([
      3e-10, 1.4e-9, 8e-10, 1.7e-9,
    ]);
    const caption = screen.getByTestId("scene-caption");
    expect(caption).toHaveTextContent(/frames skip collisions/i);
    expect(caption).toHaveTextContent("4 discs");
    expect(caption).toHaveTextContent("12345 events");
  });

  it("a one-species run draws two circles", async () => {
    mockApi({ sim: ONE_SPECIES });
    render(<GasLab />);
    await run();
    expect(screen.getAllByTestId("gas-disc")).toHaveLength(2);
  });
});

describe("GasLab: reopening a saved run with ?run=", () => {
  it("fills the form from the stored inputs and runs nothing until Run is pressed", async () => {
    const inputs = {
      species: [
        { count: 12, mass: M_HE },
        { count: 18, mass: M_AR },
      ],
      radius: 2e-10,
      box_width: 9e-9,
      box_height: 8e-9,
      temperature: 420,
      start: "equal_speeds",
      seed: 11,
      max_events: 30000,
    };
    const fetchMock = mockApi({
      experiment: {
        run_id: "abcdef123456",
        model_id: "physics.kinetic.gas",
        created_at: "2026-02-03T04:05:06Z",
        inputs,
        summary: {},
      },
    });
    window.history.pushState({}, "", "/physics/gas?run=abcdef123456");
    render(<GasLab />);
    expect(await screen.findByText(/Loaded the inputs of run abcdef12/)).toBeInTheDocument();
    expect(species(2).getByLabelText(/^Number of discs/)).toHaveValue("18");
    expect(field(/^Starting temperature/)).toHaveValue("420");
    expect(screen.getByLabelText(/^Starting speeds/)).toHaveValue("equal_speeds");
    expect(posts(fetchMock)).toHaveLength(0);
    await run();
    expect(JSON.parse(bodyOf(posts(fetchMock)[0]!))).toEqual(inputs);
  });
});
