import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { FoundationsDecayResponse } from "@/lib/api/client";
import { foundationsDecayTables } from "@/lib/export/tables";
import { toDecayRequest, toDecayValues } from "@/lib/foundations/decay/fields";
import { DecayLab } from "./DecayLab";
import { decaySentence } from "./DecayResults";
import { STALE_INPUTS_NOTE } from "./Workspace";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A hand-made response (a shape fixture): N0 = 1000, T½ = 10, H = 1, s = 2, R = 2. Expected N
// at t = 0, 5, 10: 1000, 1000/√2 ≈ 707.1, 500. None of it comes from the code.
const PARAMS = {
  n0: 1000,
  half_life: 10,
  half_lives: 1,
  steps_per_half_life: 2,
  runs: 2,
  seed: 7,
};
const SAMPLE = {
  model: { id: "physics.foundations.decay", version: "1.0.0", name: "Decay", description: "" },
  parameters: PARAMS,
  units: { time: "time units", count: "nuclei", activity: "per time unit" },
  assumptions: [{ id: "independent_nuclei", statement: "Each nucleus decays independently." }],
  decay: {
    decay_constant: Math.LN2 / 10,
    dt: 5,
    survival_per_step: Math.SQRT1_2,
    step_activity_factor: (1 - Math.SQRT1_2) / (Math.LN2 / 2),
    expected_at_half_life: 500,
    mean_at_half_life: 497,
    expected_final: 500,
    mean_final: 497,
    first_run_final: 490,
    runs_drawn: 2,
    estimates: [
      { method: "first_run", value: 9.8, note: "Read off run 1's graph." },
      { method: "mean", value: 9.9, note: "Read off the mean." },
      { method: "log_fit", value: null, note: "Too few times." },
    ],
  },
  curves: {
    t: [0, 5, 10],
    expected: [1000, 707.1, 500],
    band_low: [1000, 679, 469],
    band_high: [1000, 735, 531],
    mean: [1000, 705, 497],
    runs: [
      [1000, 700, 490],
      [1000, 710, 504],
    ],
    activity_t: [2.5, 7.5],
    activity_first_run: [60, 42],
    activity_expected: [58.58, 41.42],
  },
  checks: [
    {
      id: "decays_add_up",
      label: "Decays add up",
      value: 0,
      threshold: 0,
      passed: true,
      kind: "exact_identity",
      note: "note",
    },
  ],
  notes: ["The band is pointwise."],
  metadata: {
    run_id: "decay-run-1",
    created_at: "2026-01-01T00:00:00Z",
    input_hash: "f".repeat(64),
    simforge_version: "0.1.0",
    python_version: "3.12",
    numpy_version: "2",
    scipy_version: "1",
    platform: "test",
    elapsed_ms: 1,
    experiment_saved: true,
  },
} as unknown as FoundationsDecayResponse;

function mockApi(sim: unknown = SAMPLE, status = 200) {
  const json = (body: unknown, s = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status: s,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (String(url).endsWith("/decay/simulate") && init?.method === "POST")
      return json(sim, status);
    if (String(url).endsWith("/decay/presets"))
      return json([{ id: "few_nuclei", note: "50 nuclei: lumpy.", request: { n0: 50 } }]);
    return json({ detail: `unexpected ${url}` }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const field = (label: RegExp) => screen.getByLabelText(label);
const posts = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter((c) => String(c[0]).endsWith("/simulate"));
const run = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Run" }));
  await screen.findByText(/Run complete/);
};

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("decay fields", () => {
  it("builds the contract's defaults (DecayInputs in schemas.py)", () => {
    expect(toDecayRequest(toDecayValues({}))).toEqual({
      n0: 1000,
      half_life: 10,
      half_lives: 6,
      steps_per_half_life: 10,
      runs: 20,
      seed: 12345,
    });
  });

  it("round-trips a stored run", () => {
    expect(toDecayRequest(toDecayValues(PARAMS))).toEqual(PARAMS);
  });
});

describe("DecayLab", () => {
  it("sends the inputs and shows the estimates and the sentence", async () => {
    const fetchMock = mockApi();
    render(<DecayLab />);
    for (const [label, v] of [
      [/^Run for/, "1"],
      [/^Steps per half-life/, "2"],
      [/^Number of runs/, "2"],
      [/^Random seed/, "7"],
    ] as const) {
      await userEvent.clear(field(label));
      await userEvent.type(field(label), v);
    }
    await run();
    expect(JSON.parse(posts(fetchMock)[0]![1]!.body as string)).toEqual(PARAMS);
    const results = within(screen.getByRole("region", { name: "Results" }));
    expect(results.getByTestId("estimate-first_run")).toHaveTextContent("9.8");
    expect(results.getByTestId("estimate-log_fit")).toHaveTextContent("none");
    expect(results.getByTestId("mean-at-half-life")).toHaveTextContent("497 / 500");
    expect(screen.getByTestId("decay-sentence")).toHaveTextContent(
      "After one half-life the 2 runs have 497 nuclei left on average",
    );
  });

  it("loads a preset with its note", async () => {
    mockApi();
    render(<DecayLab />);
    await userEvent.click(await screen.findByRole("button", { name: "few nuclei" }));
    expect(field(/^Nuclei at the start/)).toHaveValue("50");
    expect(screen.getByText("50 nuclei: lumpy.")).toBeInTheDocument();
  });

  it("blocks a fractional number of runs without calling the server", async () => {
    const fetchMock = mockApi();
    render(<DecayLab />);
    await userEvent.clear(field(/^Number of runs/));
    await userEvent.type(field(/^Number of runs/), "2.5");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.getByText("Must be a whole number")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("shows the server's refusal and flags stale inputs", async () => {
    mockApi({ detail: "over the limit of 100,000" }, 422);
    render(<DecayLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("over the limit");
    vi.unstubAllGlobals();
    mockApi();
    await run();
    await userEvent.type(field(/^Random seed/), "1");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });
});

describe("decaySentence and CSV tables", () => {
  it("says one run when there is one", () => {
    const one = { ...SAMPLE, parameters: { ...PARAMS, runs: 1 } } as FoundationsDecayResponse;
    expect(decaySentence(one)).toContain("After one half-life the run has 497 nuclei left;");
  });

  it("exports the counts with one column per drawn run, and the activity", () => {
    const [counts, activity] = foundationsDecayTables(SAMPLE);
    expect(counts!.columns.map((c) => c.name)).toEqual([
      "t",
      "expected",
      "band_low",
      "band_high",
      "mean",
      "run_1",
      "run_2",
    ]);
    expect(activity!.columns[1]!.values).toEqual([60, 42]);
  });
});
