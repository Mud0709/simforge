/**
 * Roadmap 3.7, slice 3: the "Sensitivity" panel on /economy/nk3
 * (docs/plans/ROADMAP_3_7_PLAN.md, D2, D4, D5 and slice 3's acceptance). Mirrors
 * Nk3MonteCarloPanel.test.tsx.
 *
 * What is fixed here (the plan leaves the labels open; they are those of the shipped panel):
 * - `Nk3SensitivityPanel` takes `parameters` (the NK form's five numbers, sent as they are) and an
 *   optional `initial` (a reopened run), all typed text. It is a `<section>` named by its h2
 *   "Sensitivity".
 * - Controls: selects "Outcome", "Shock" (the 3.4 library, GET .../impulse-responses/library) and
 *   "Parameter to sweep"; inputs "Shock persistence ρ" (persistent presets only), "Sensitivity
 *   horizon", "Tornado change δ", "Sweep from", "Sweep to", "Sweep points"; button "Run
 *   sensitivity". Defaults (plan D2, D4, D5): half-life, demand.one_off, horizon 40, δ 0.1, sweep
 *   of κ over its whole range 0.01 to 5, 41 points.
 * - Request: POST /api/v1/economy/nk3/sensitivity/simulate with {parameters, outcome, preset,
 *   persistence (a number or null), horizon, delta, sweep_parameter, lower, upper, n_points}.
 *   An invalid field is `aria-invalid="true"` after Run (the outcome / shock clash and a range
 *   that is not increasing are flagged too); nothing is sent.
 * - After a run: `table aria-label="Tornado values"` with one row per parameter
 *   (`data-testid="tornado-row-<parameter>"`) in the response's order (rank 1 first), cells
 *   rank, low value, high value, outcome at low, outcome at high, swing, note; two charts titled
 *   "Tornado: <label>" and "Sweep of <symbol>: <label>"; `sens-base`, `sens-gaps`,
 *   `sens-minimum`, `sens-maximum`, `sens-stale`; the checks table; one CSV button per table.
 *
 * The response below is hand-made (display only, not computed by any model); every cell has its
 * own binary fraction, so a swapped or merged field shows. The text the page must show is
 * written out by hand.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { Nk3Parameters, SensitivityResponse } from "@/lib/api/client";
import { Nk3SensitivityPanel } from "./Nk3SensitivityPanel";
import { typed } from "./typed.fixture";

// Plotly needs a real browser; the mock keeps the traces it was handed (as JSON in an attribute).
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, data }: { title: string; data: unknown }) => (
    <div role="img" aria-label={title} data-traces={JSON.stringify(data)} />
  ),
}));

type Trace = {
  name?: string;
  x?: (number | null)[];
  y?: (number | string | null)[];
  base?: number;
  orientation?: string;
  line?: { dash?: string };
};
const traces = (title: string): Trace[] =>
  JSON.parse(screen.getByRole("img", { name: title }).getAttribute("data-traces")!) as Trace[];
const norm = (s: string | null) => (s ?? "").replace(/−/g, "-").replace(/\s+/g, " ").trim();

// Parameters of the NK form that no default uses (the panel must send these, not defaults).
const PARAMS: Nk3Parameters = { a: 4.5, kappa: 0.45, phi_pi: 0.65, phi_x: 0.15, beta: 2.2 };

// ---------- a hand-made response ----------
const UNSTABLE = "unstable: κaφ_π must lie in (0, 2(1 − aφ_x))";
const INITIAL = {
  outcome: "asymptotic_half_life",
  preset: "demand.one_off",
  persistence: "",
  horizon: "12",
  delta: "0.25",
  sweep_parameter: "kappa",
  lower: "0.5",
  upper: "2.5",
  n_points: "5",
};
const row = (parameter: string, over: Record<string, unknown>) => ({
  parameter,
  base_parameter_value: 1,
  low_parameter_value: 0.75,
  high_parameter_value: 1.25,
  low_clamped: false,
  high_clamped: false,
  low: 1,
  high: 2,
  low_reason: null,
  high_reason: null,
  swing: 1,
  rank: 1,
  tied: false,
  note: null,
  ...over,
});
// In display order (rank 1 first): a null side first; then the tied pair; then by swing.
const TORNADO = [
  row("phi_x", {
    low_parameter_value: 0.1125,
    high_parameter_value: 0.1875,
    low: null,
    high: 4.75,
    low_reason: UNSTABLE,
    swing: null,
    rank: 1,
    note: "leaves the stable or defined region within ±0.25",
  }),
  row("kappa", {
    low_parameter_value: 0.3375,
    high_parameter_value: 0.5625,
    low: 5.25,
    high: 3.75,
    swing: 1.5,
    rank: 2,
    tied: true,
  }),
  row("phi_pi", {
    low_parameter_value: 0.4875,
    high_parameter_value: 0.8125,
    low: 3,
    high: 4.5,
    swing: 1.5,
    rank: 3,
    tied: true,
  }),
  row("a", {
    low_parameter_value: 3.375,
    high_parameter_value: 5,
    high_clamped: true,
    low: 4,
    high: 4.625,
    swing: 0.625,
    rank: 4,
    note: "the outcome turns between them: the swing understates the change",
  }),
  row("beta", {
    low_parameter_value: 1.65,
    high_parameter_value: 2.75,
    low: 4.5,
    high: 4.5,
    swing: 0,
    rank: 5,
  }),
];

function response(over: Record<string, unknown> = {}): SensitivityResponse {
  return {
    model: {
      id: "economy.nk3.sensitivity",
      version: "1.0.0",
      name: "NK sensitivity",
      description: "",
    },
    metadata: { run_id: "0123abcd-0000-0000-0000-000000000000" },
    // Another key order than the form's: the stale test must not depend on it.
    parameters: { beta: 2.2, phi_x: 0.15, phi_pi: 0.65, kappa: 0.45, a: 4.5 },
    outcome: "asymptotic_half_life",
    preset: "demand.one_off",
    persistence: null,
    horizon: 12,
    delta: 0.25,
    sweep_parameter: "kappa",
    lower: 0.5,
    upper: 2.5,
    n_points: 5,
    outcome_label: "Asymptotic half-life",
    outcome_unit: "periods",
    uses: ["a", "kappa", "phi_pi", "preset"],
    closed_form: "ln 2/(−ln r), r = max(ρ(A), ρ_shock)",
    units: { period: "periods" },
    assumptions: [
      { id: "one_at_a_time", statement: "ONE-AT-A-TIME statement." },
      { id: "sweep_grid", statement: "SWEEP-GRID statement." },
      { id: "unit_shock", statement: "UNIT-SHOCK statement." },
      { id: "other_hidden", statement: "OTHER-HIDDEN statement." },
    ],
    base_value: 4.5,
    base_reason: null,
    tornado: TORNADO,
    sweep: {
      values: [0.5, 1, 1.5, 2, 2.5],
      outcome: [5.5, 2.25, 3.5, null, null],
      reasons: [null, null, null, UNSTABLE, UNSTABLE],
      // The closed form has a value at index 3 too: the chart must still show a gap there.
      exact: [5.5625, 2.1875, 3.4375, 7, null],
    },
    minimum: { at: 1.0625, value: 2.125, grid_index: 1, refined: true, reason: null },
    maximum: {
      at: 0.5,
      value: 5.5,
      grid_index: 0,
      refined: false,
      reason: "at the edge of the range",
    },
    interior_peaks: 1,
    summary: {
      base_value: 4.5,
      tornado: {},
      minimum: { at: 1.0625, value: 2.125 },
      maximum: { at: 0.5, value: 5.5 },
      undefined_points: 2,
      interior_peaks: 1,
    },
    checks: [
      {
        id: "SN-C1",
        label: "Computed values agree with the closed form",
        value: 0.25,
        threshold: 1,
        passed: true,
        kind: "numerical_diagnostic",
        note: "n",
      },
      {
        id: "SN-C3",
        label: "The base value equals a separate run of the base",
        value: 0,
        threshold: 0,
        passed: true,
        kind: "exact_identity",
        note: "n",
      },
    ],
    method_note: "Method note text.",
    illustrative_note: "Illustrative model output, not a forecast.",
    ...over,
  } as unknown as SensitivityResponse;
}

// The 3.4 library the Shock select is filled from (the panel's only GET).
const LIBRARY = [
  "demand.one_off",
  "demand.persistent",
  "demand.permanent",
  "fiscal.one_off",
  "monetary.persistent",
  "cost_push.one_off",
  "cost_push.persistent",
].map((id) => ({
  id,
  kind: id.split(".")[0],
  profile: id.split(".")[1],
  name: id,
  description: "d",
}));

/** GET answers the library; every POST answers `post` (a body, with a status). */
function mockApi(post: unknown = response(), status = 200) {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((_url, init) => {
    const isPost = init?.method === "POST";
    return Promise.resolve(
      new Response(JSON.stringify(isPost ? post : LIBRARY), {
        status: isPost ? status : 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
const posts = (fn: ReturnType<typeof mockApi>) =>
  fn.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
const bodyOf = (fn: ReturnType<typeof mockApi>, n = 0) =>
  JSON.parse((posts(fn)[n]![1] as RequestInit).body as string);

afterEach(() => vi.unstubAllGlobals());

type Props = Parameters<typeof Nk3SensitivityPanel>[0];
/** Renders the panel and waits until the Shock select has its options. */
async function panel(props: Props = { parameters: PARAMS }) {
  const view = render(<Nk3SensitivityPanel {...props} />);
  await screen.findByRole("option", { name: "demand.one_off" });
  return view;
}
const OUTCOME = () => screen.getByLabelText("Outcome") as HTMLSelectElement;
const SHOCK = () => screen.getByLabelText("Shock") as HTMLSelectElement;
const PARAM = () => screen.getByLabelText("Parameter to sweep") as HTMLSelectElement;
const RHO = () => screen.getByLabelText(/^Shock persistence/);
const H = () => screen.getByLabelText(/^Horizon/);
const DELTA = () => screen.getByLabelText(/^Tornado change/);
const LO = () => screen.getByLabelText(/^Sweep from/);
const HI = () => screen.getByLabelText(/^Sweep to/);
const NP = () => screen.getByLabelText(/^Sweep points/);
async function type(el: HTMLElement, value: string) {
  await userEvent.clear(el);
  if (value) await userEvent.type(el, value);
}
const run = () => userEvent.click(screen.getByRole("button", { name: "Run sensitivity" }));
const tornadoTable = () => screen.findByRole("table", { name: "Tornado values" });

describe("Nk3SensitivityPanel: the form and the request", () => {
  it("is a region 'Sensitivity' with the plan's defaults and no results before a run", async () => {
    mockApi();
    await panel();
    expect(screen.getByRole("region", { name: "Sensitivity" })).toBeInTheDocument();
    expect(OUTCOME().value).toBe("asymptotic_half_life");
    expect(SHOCK().value).toBe("demand.one_off");
    expect(PARAM().value).toBe("kappa");
    expect(H()).toHaveValue("40");
    expect(DELTA()).toHaveValue("0.1");
    expect(LO()).toHaveValue("0.01");
    expect(HI()).toHaveValue("5");
    expect(NP()).toHaveValue("41");
    expect(screen.queryByLabelText(/^Shock persistence/)).toBeNull(); // one-off: no persistence
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByTestId("sens-stale")).toBeNull();
  });

  it("offers the six outcomes and the five parameters", async () => {
    mockApi();
    await panel();
    expect(
      within(OUTCOME())
        .getAllByRole("option")
        .map((o) => (o as HTMLOptionElement).value),
    ).toEqual([
      "asymptotic_half_life",
      "spectral_radius",
      "sacrifice_ratio",
      "cumulative_output",
      "cumulative_unemployment",
      "inflation_long_run",
    ]);
    expect(
      within(PARAM())
        .getAllByRole("option")
        .map((o) => (o as HTMLOptionElement).value),
    ).toEqual(["a", "kappa", "phi_pi", "phi_x", "beta"]);
  });

  it("POSTs the defaults with the parameters of the props, numbers as numbers", async () => {
    const fn = mockApi();
    await panel();
    await run();
    await tornadoTable();
    expect(posts(fn)).toHaveLength(1);
    expect(posts(fn)[0]![0]).toBe("/api/v1/economy/nk3/sensitivity/simulate");
    expect(bodyOf(fn)).toMatchObject({
      parameters: PARAMS,
      outcome: "asymptotic_half_life",
      preset: "demand.one_off",
      persistence: null,
      horizon: 40,
      delta: 0.1,
      sweep_parameter: "kappa",
      lower: 0.01,
      upper: 5,
      n_points: 41,
    });
  });

  it("sends the typed outcome, shock, persistence, horizon, δ, parameter, range and points", async () => {
    const fn = mockApi();
    await panel();
    await userEvent.selectOptions(OUTCOME(), "cumulative_output");
    await userEvent.selectOptions(SHOCK(), "monetary.persistent");
    await type(RHO(), "0.35");
    await type(H(), "27");
    await type(DELTA(), "0.2");
    await userEvent.selectOptions(PARAM(), "phi_pi");
    await type(LO(), "0.25");
    await type(HI(), "3.5");
    await type(NP(), "23");
    await run();
    await tornadoTable();
    expect(bodyOf(fn)).toMatchObject({
      parameters: PARAMS,
      outcome: "cumulative_output",
      preset: "monetary.persistent",
      persistence: 0.35,
      horizon: 27,
      delta: 0.2,
      sweep_parameter: "phi_pi",
      lower: 0.25,
      upper: 3.5,
      n_points: 23,
    });
  });

  it("accepts the limits themselves: δ 0.01 and 0.5, horizon 2 and 400, 5 and 201 points, the full range", async () => {
    const fn = mockApi();
    await panel();
    await type(DELTA(), "0.01");
    await type(H(), "2");
    await type(NP(), "5");
    await run();
    await tornadoTable();
    expect(bodyOf(fn)).toMatchObject({
      delta: 0.01,
      horizon: 2,
      n_points: 5,
      lower: 0.01,
      upper: 5,
    });
    await type(DELTA(), "0.5");
    await type(H(), "400");
    await type(NP(), "201");
    await run();
    await vi.waitFor(() => expect(posts(fn)).toHaveLength(2));
    expect(bodyOf(fn, 1)).toMatchObject({ delta: 0.5, horizon: 400, n_points: 201 });
  });

  it("shows persistence only for a persistent shock, sends null otherwise, and caps cost-push at 0.9", async () => {
    const fn = mockApi();
    await panel();
    await userEvent.selectOptions(SHOCK(), "demand.persistent");
    expect(RHO()).toHaveValue("0.5");
    await type(RHO(), "0.95");
    await run();
    await tornadoTable();
    expect(bodyOf(fn).persistence).toBe(0.95);
    // 0.93 is fine for demand (cap 0.95) but not for cost-push (cap 0.9, 3.3 D3).
    await type(RHO(), "0.93");
    await userEvent.selectOptions(SHOCK(), "cost_push.persistent");
    await run();
    expect(RHO()).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(1);
    await type(RHO(), "0.9");
    await run();
    await vi.waitFor(() => expect(posts(fn)).toHaveLength(2));
    expect(bodyOf(fn, 1)).toMatchObject({ preset: "cost_push.persistent", persistence: 0.9 });
    // A one-off shock has no persistence: the field goes and null is sent.
    await userEvent.selectOptions(SHOCK(), "fiscal.one_off");
    expect(screen.queryByLabelText(/^Shock persistence/)).toBeNull();
    await run();
    await vi.waitFor(() => expect(posts(fn)).toHaveLength(3));
    expect(bodyOf(fn, 2)).toMatchObject({ preset: "fiscal.one_off", persistence: null });
  });

  it("shows the server's 422 message and no results", async () => {
    mockApi({ detail: "unstable parameters: the base is outside the stable region" }, 422);
    await panel();
    await run();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /the base is outside the stable region/,
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("refuses a non-finite model parameter without sending anything", async () => {
    const fn = mockApi();
    await panel({ parameters: { ...PARAMS, kappa: Number.NaN } });
    await run();
    expect(screen.getByRole("alert")).toHaveTextContent(/economy and policy rule/i);
    expect(posts(fn)).toHaveLength(0);
  });
});

describe("Nk3SensitivityPanel: validation blocks the request (plan D4, D5, D8)", () => {
  // [what, field, typed]; each is refused client-side, nothing is sent. The sweep is of κ, whose
  // range is 0.01 to 5 (the Nk3Parameters schema).
  it.each([
    ["range start below κ's minimum 0.01", () => LO(), "0.005"],
    ["range start above κ's maximum 5", () => LO(), "5.5"],
    ["range start negative", () => LO(), "-1"],
    ["range start empty", () => LO(), ""],
    ["range start not a number", () => LO(), "abc"],
    ["range end above κ's maximum 5", () => HI(), "5.5"],
    ["range end below κ's minimum 0.01", () => HI(), "0.005"],
    ["range end empty", () => HI(), ""],
    ["range end not a number", () => HI(), "abc"],
    ["points below 5", () => NP(), "4"],
    ["points above 201", () => NP(), "202"],
    ["points not whole", () => NP(), "41.5"],
    ["points empty", () => NP(), ""],
    ["δ below 0.01", () => DELTA(), "0.009"],
    ["δ above 0.5", () => DELTA(), "0.51"],
    ["δ negative", () => DELTA(), "-0.1"],
    ["δ empty", () => DELTA(), ""],
    ["δ not a number", () => DELTA(), "abc"],
    ["horizon below 2", () => H(), "1"],
    ["horizon above 400", () => H(), "401"],
    ["horizon not whole", () => H(), "10.5"],
    ["horizon empty", () => H(), ""],
  ])("%s", async (_what, field, typed) => {
    const fn = mockApi();
    await panel();
    await type(field(), typed);
    await run();
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("a range with the start above the end, or equal to it, is refused; the end is flagged", async () => {
    const fn = mockApi();
    await panel();
    await type(LO(), "3");
    await type(HI(), "2");
    await run();
    expect(HI()).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
    await type(HI(), "3"); // equal: lower < upper is strict
    await run();
    expect(HI()).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
    await type(HI(), "3.5");
    await run();
    await tornadoTable();
    expect(bodyOf(fn)).toMatchObject({ lower: 3, upper: 3.5 });
  });

  it("persistence 0.96 (demand) and 0.91 (cost-push) are refused", async () => {
    const fn = mockApi();
    await panel();
    await userEvent.selectOptions(SHOCK(), "demand.persistent");
    await type(RHO(), "0.96");
    await run();
    expect(RHO()).toHaveAttribute("aria-invalid", "true");
    await userEvent.selectOptions(SHOCK(), "cost_push.persistent");
    await type(RHO(), "0.91");
    await run();
    expect(RHO()).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
  });

  it("long-run inflation after a temporary shock is refused with an alert; a permanent shock goes through", async () => {
    const fn = mockApi();
    await panel();
    await userEvent.selectOptions(OUTCOME(), "inflation_long_run");
    expect(screen.queryByRole("alert")).toBeNull(); // nothing is said before Run
    await run();
    expect(screen.getByRole("alert")).toHaveTextContent(/permanent/i);
    expect(posts(fn)).toHaveLength(0);
    // A persistent shock is temporary too (it fades): still refused.
    await userEvent.selectOptions(SHOCK(), "demand.persistent");
    await run();
    expect(screen.getByRole("alert")).toHaveTextContent(/permanent/i);
    expect(posts(fn)).toHaveLength(0);
    await userEvent.selectOptions(SHOCK(), "demand.permanent");
    await run();
    await tornadoTable();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(bodyOf(fn)).toMatchObject({
      outcome: "inflation_long_run",
      preset: "demand.permanent",
      persistence: null,
    });
  });
});

describe("Nk3SensitivityPanel: the sweep parameter and its range (plan D5)", () => {
  // [parameter, lowest, highest]: the bounds of Nk3Parameters (the backend's schema).
  it.each([
    ["a", "0.01", "5"],
    ["kappa", "0.01", "5"],
    ["phi_pi", "0.01", "5"],
    ["phi_x", "0", "5"],
    ["beta", "0.5", "10"],
  ])("changing the parameter to %s resets the range to %s .. %s", async (p, lo, hi) => {
    const fn = mockApi();
    await panel();
    await type(LO(), "1");
    await type(HI(), "2");
    await userEvent.selectOptions(PARAM(), p);
    expect(LO()).toHaveValue(lo);
    expect(HI()).toHaveValue(hi);
    await run();
    await tornadoTable();
    expect(bodyOf(fn)).toMatchObject({ sweep_parameter: p, lower: Number(lo), upper: Number(hi) });
  });

  it("a range typed for one parameter is replaced, not kept, when the parameter changes back", async () => {
    mockApi();
    await panel();
    await userEvent.selectOptions(PARAM(), "beta");
    await type(LO(), "3");
    await type(HI(), "9");
    await userEvent.selectOptions(PARAM(), "kappa");
    expect(LO()).toHaveValue("0.01");
    expect(HI()).toHaveValue("5");
  });

  it("checks the range against the chosen parameter's own bounds", async () => {
    const fn = mockApi();
    await panel();
    // β: 0.5 to 10. 0.4 and 10.5 are outside; 5.5 (fine for κ) is inside.
    await userEvent.selectOptions(PARAM(), "beta");
    await type(LO(), "0.4");
    await run();
    expect(LO()).toHaveAttribute("aria-invalid", "true");
    await type(LO(), "0.5");
    await type(HI(), "10.5");
    await run();
    expect(HI()).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
    await type(HI(), "9.5");
    await run();
    await tornadoTable();
    expect(bodyOf(fn)).toMatchObject({ sweep_parameter: "beta", lower: 0.5, upper: 9.5 });
    // φ_x may start at 0, κ may not.
    await userEvent.selectOptions(PARAM(), "kappa");
    await type(LO(), "0");
    await run();
    expect(LO()).toHaveAttribute("aria-invalid", "true");
    await userEvent.selectOptions(PARAM(), "phi_x");
    expect(LO()).toHaveValue("0");
    expect(LO()).toHaveAttribute("aria-invalid", "false");
  });
});

describe("Nk3SensitivityPanel: the tornado", () => {
  async function ran() {
    const fn = mockApi();
    await panel({ parameters: PARAMS, initial: INITIAL });
    await run();
    const table = await tornadoTable();
    return { fn, table };
  }
  const cells = (parameter: string) =>
    within(screen.getByTestId(`tornado-row-${parameter}`))
      .getAllByRole("cell")
      .map((c) => norm(c.textContent));
  const head = (parameter: string) =>
    norm(within(screen.getByTestId(`tornado-row-${parameter}`)).getByRole("rowheader").textContent);

  it("lists the five parameters in rank order, as the server sent them", async () => {
    await ran();
    expect(
      screen.getAllByTestId(/^tornado-row-/).map((r) => r.getAttribute("data-testid")),
    ).toEqual([
      "tornado-row-phi_x",
      "tornado-row-kappa",
      "tornado-row-phi_pi",
      "tornado-row-a",
      "tornado-row-beta",
    ]);
    expect(["phi_x", "kappa", "phi_pi", "a", "beta"].map((p) => cells(p)[0])).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
  });

  it("names the parameters by their symbols and marks a tie with '(tied)' on exactly the tied rows", async () => {
    await ran();
    expect(head("phi_x")).toBe("φ_x");
    expect(head("kappa")).toBe("κ (tied)");
    expect(head("phi_pi")).toBe("φ_π (tied)");
    expect(head("a")).toBe("a");
    expect(head("beta")).toBe("β");
  });

  it("shows each row's values, '(clamped)' only on the clamped side, null as a dash, and the note", async () => {
    await ran();
    // [rank, low value, high value, outcome at low, outcome at high, swing, note]
    expect(cells("phi_x")).toEqual([
      "1",
      "0.1125",
      "0.1875",
      "—",
      "4.75",
      "—",
      "leaves the stable or defined region within ±0.25",
    ]);
    expect(cells("kappa")).toEqual(["2", "0.3375", "0.5625", "5.25", "3.75", "1.5", ""]);
    expect(cells("phi_pi")).toEqual(["3", "0.4875", "0.8125", "3", "4.5", "1.5", ""]);
    expect(cells("a")).toEqual([
      "4",
      "3.375",
      "5 (clamped)",
      "4",
      "4.625",
      "0.625",
      "the outcome turns between them: the swing understates the change",
    ]);
    expect(cells("beta")).toEqual(["5", "1.65", "2.75", "4.5", "4.5", "0", ""]);
  });

  it("says '(clamped)' on the low side too, and shows a reason when the row has no note", async () => {
    mockApi(
      response({
        tornado: [
          row("beta", {
            low_parameter_value: 0.5,
            low_clamped: true,
            high_parameter_value: 2.75,
            low: null,
            high: null,
            low_reason: "LOW-REASON text",
            high_reason: "HIGH-REASON text",
            swing: null,
            rank: 1,
          }),
          row("a", {
            low: 4,
            high: null,
            high_reason: "HIGH-ONLY reason",
            swing: null,
            rank: 2,
          }),
        ],
      }),
    );
    await panel({ parameters: PARAMS, initial: INITIAL });
    await run();
    await tornadoTable();
    // The low reason wins over the high reason; both sides keep their own reason as a tooltip.
    const beta = within(screen.getByTestId("tornado-row-beta")).getAllByRole("cell");
    expect(norm(beta[1]!.textContent)).toBe("0.5 (clamped)");
    expect(norm(beta[2]!.textContent)).toBe("2.75");
    expect(norm(beta[6]!.textContent)).toBe("LOW-REASON text");
    expect(beta[3]).toHaveAttribute("title", "LOW-REASON text");
    expect(beta[4]).toHaveAttribute("title", "HIGH-REASON text");
    const a = within(screen.getByTestId("tornado-row-a")).getAllByRole("cell");
    expect(norm(a[6]!.textContent)).toBe("HIGH-ONLY reason");
  });

  it("draws a horizontal bar chart from the base value: rank 1 on top, low and high by colour and by label", async () => {
    await ran();
    const t = traces("Tornado: Asymptotic half-life");
    expect(t).toHaveLength(2);
    const [low, high] = [
      t.find((s) => /lowered/.test(s.name ?? ""))!,
      t.find((s) => /raised/.test(s.name ?? ""))!,
    ];
    expect(low.name).toContain("0.75"); // the δ of the run
    expect(high.name).toContain("1.25");
    expect(low.name).not.toBe(high.name);
    for (const s of [low, high]) {
      expect(s.orientation).toBe("h");
      expect(s.base).toBe(4.5); // bars start at the base value
    }
    // Plotly draws the first category at the bottom: the list is reversed, rank 1 last.
    const labels = [
      "Okun coefficient β",
      "Rate sensitivity a",
      "Inflation response φ_π (tied)",
      "Phillips slope κ (tied)",
      "Output response φ_x",
    ];
    expect(low.y).toEqual(labels);
    expect(high.y).toEqual(labels);
    // Bar lengths are the outcome minus the base 4.5 (binary fractions: exact); a null side is a gap.
    expect(low.x).toEqual([0, -0.5, -1.5, 0.75, null]);
    expect(high.x).toEqual([0, 0.125, 0, -0.75, 0.25]);
    // Colour is never the only cue: each side's bars are also labelled in text.
    const colour = (s: Trace) => (s as unknown as { marker: { color: string } }).marker.color;
    expect(colour(low)).not.toBe(colour(high));
    const text = (s: Trace) => (s as unknown as { text: string[] }).text;
    expect(text(low)).toEqual(["low", "low", "low", "low", ""]);
    expect(text(high)).toEqual(["high", "high", "high", "high", "high"]);
  });

  it("says no tornado can be drawn when the base is undefined, and gives the reason", async () => {
    mockApi(response({ base_value: null, base_reason: "BASE-REASON text", tornado: [] }));
    await panel({ parameters: PARAMS, initial: INITIAL });
    await run();
    await screen.findByTestId("sens-base");
    expect(screen.getByTestId("sens-base")).toHaveTextContent("undefined (BASE-REASON text)");
    expect(screen.queryByRole("img", { name: /^Tornado/ })).toBeNull();
    expect(screen.getByText(/no tornado can be drawn/)).toBeInTheDocument();
  });
});

describe("Nk3SensitivityPanel: the sweep, the extremes and the closed form", () => {
  async function ran(over: Record<string, unknown> = {}) {
    mockApi(response(over));
    await panel({ parameters: PARAMS, initial: INITIAL });
    await run();
    await tornadoTable();
  }

  it("states the base value as computed, what it depends on, and the closed form", async () => {
    await ran();
    const base = norm(typed(screen.getByTestId("sens-base")));
    expect(base).toContain("Asymptotic half-life at the form's parameters (computed): 4.5 periods");
    expect(base).toContain("It depends on: a, κ, φ_π, the shock.");
    expect(base).toContain("Exact closed form: ln 2/(-ln r), r = max(ρ(A), ρ_shock).");
  });

  it("shows no closed form when the outcome has none", async () => {
    await ran({ closed_form: null });
    expect(norm(screen.getByTestId("sens-base").textContent)).not.toMatch(/closed form/i);
  });

  it("draws the sweep with a gap where the outcome is undefined, the closed form dashed beside it, and the extremes", async () => {
    await ran();
    const t = traces("Sweep of κ: Asymptotic half-life");
    const computed = t.find((s) => s.name === "Computed")!;
    expect(computed.x).toEqual([0.5, 1, 1.5, 2, 2.5]);
    expect(computed.y).toEqual([5.5, 2.25, 3.5, null, null]);
    const exact = t.find((s) => /exact/i.test(s.name ?? ""))!;
    expect(exact.line?.dash).toBe("dash");
    // The closed form is hidden wherever the computed outcome is a gap (index 3 holds a 7).
    expect(exact.y).toEqual([5.5625, 2.1875, 3.4375, null, null]);
    const low = t.find((s) => /^Lowest/.test(s.name ?? ""))!;
    expect(low.name).toBe("Lowest (refined)");
    expect([low.x, low.y]).toEqual([[1.0625], [2.125]]);
    const high = t.find((s) => /^Highest/.test(s.name ?? ""))!;
    expect(high.name).toBe("Highest"); // not refined: no such word
    expect([high.x, high.y]).toEqual([[0.5], [5.5]]);
  });

  it("draws no closed-form line when the response has none, and no marker for a missing extreme", async () => {
    await ran({
      sweep: {
        values: [0.5, 1, 1.5, 2, 2.5],
        outcome: [null, null, null, null, null],
        reasons: Array(5).fill(UNSTABLE),
        exact: null,
      },
      minimum: {
        at: null,
        value: null,
        grid_index: null,
        refined: false,
        reason: "no defined point",
      },
      maximum: {
        at: null,
        value: null,
        grid_index: null,
        refined: false,
        reason: "no defined point",
      },
      summary: { ...response().summary, undefined_points: 5 },
    });
    const t = traces("Sweep of κ: Asymptotic half-life");
    expect(t.map((s) => s.name)).toEqual(["Computed"]);
    expect(screen.getByTestId("sens-minimum")).toHaveTextContent("Lowest: — at κ = —");
    expect(screen.getByTestId("sens-minimum")).toHaveTextContent("no defined point");
  });

  it("names a refined extreme as refined and a grid extreme with the reason it stayed on the grid", async () => {
    await ran();
    expect(norm(screen.getByTestId("sens-minimum").textContent)).toBe(
      "Lowest: 2.125 at κ = 1.0625 (refined between grid points with Brent's method)",
    );
    expect(norm(screen.getByTestId("sens-maximum").textContent)).toBe(
      "Highest: 5.5 at κ = 0.5 (grid point: at the edge of the range)",
    );
    expect(screen.getByTestId("sens-maximum")).not.toHaveTextContent(/refined/);
  });

  it("a grid extreme without a reason says just 'grid point'", async () => {
    await ran({
      maximum: { at: 1.5, value: 3.5, grid_index: 2, refined: false, reason: null },
    });
    expect(norm(screen.getByTestId("sens-maximum").textContent)).toBe(
      "Highest: 3.5 at κ = 1.5 (grid point)",
    );
  });

  it("counts the gaps and quotes the first reason", async () => {
    await ran();
    expect(norm(typed(screen.getByTestId("sens-gaps")))).toBe(
      `2 of 5 sweep points are gaps; for example: ${norm(UNSTABLE)}.`,
    );
  });

  it("shows no gap note when every sweep point is defined", async () => {
    await ran({
      sweep: {
        values: [0.5, 1, 1.5, 2, 2.5],
        outcome: [5.5, 2.25, 3.5, 4, 4.5],
        reasons: Array(5).fill(null),
        exact: null,
      },
      summary: { ...response().summary, undefined_points: 0 },
    });
    expect(screen.queryByTestId("sens-gaps")).toBeNull();
  });

  it("warns that the extremes are local when the sweep turns more than once, and not otherwise", async () => {
    await ran({ interior_peaks: 3 });
    expect(screen.getByText(/turns 3 times inside the range/)).toBeInTheDocument();
    expect(screen.getByText(/local/)).toBeInTheDocument();
  });

  it("says nothing about local extremes for one turn", async () => {
    await ran({ interior_peaks: 1 });
    expect(screen.queryByText(/turns \d+ times/)).toBeNull();
  });

  it("shows the three named assumptions only, the method note, the illustrative note and the checks", async () => {
    await ran();
    expect(screen.getByText("ONE-AT-A-TIME statement.")).toBeInTheDocument();
    expect(screen.getByText("SWEEP-GRID statement.")).toBeInTheDocument();
    expect(screen.getByText("UNIT-SHOCK statement.")).toBeInTheDocument();
    expect(screen.queryByText("OTHER-HIDDEN statement.")).toBeNull();
    expect(screen.getByText("Method note text.")).toBeInTheDocument();
    expect(screen.getByTestId("illustrative-note")).toHaveTextContent(/not a forecast/);
    expect(screen.getByTestId("check-SN-C1")).toHaveTextContent(
      "Computed values agree with the closed form",
    );
    expect(screen.getByTestId("check-SN-C1")).toHaveTextContent("Numerical diagnostic");
    expect(screen.getByTestId("check-SN-C3")).toHaveTextContent("Exact identity");
  });

  it("offers a CSV download of the tornado and of the sweep", async () => {
    await ran();
    const buttons = screen.getAllByRole("button", { name: /^Download .*\(CSV\)$/ });
    expect(buttons).toHaveLength(2);
    expect(buttons.map((b) => b.textContent)).toEqual([
      expect.stringMatching(/^Download Tornado of Asymptotic half-life/),
      "Download Sweep of kappa from 0.5 to 2.5 (CSV)",
    ]);
  });
});

describe("Nk3SensitivityPanel: results that no longer match the inputs are marked", () => {
  async function ran() {
    mockApi();
    const view = await panel({ parameters: PARAMS, initial: INITIAL });
    await run();
    await tornadoTable();
    return view;
  }
  const same = () => <Nk3SensitivityPanel parameters={PARAMS} initial={INITIAL} />;

  it("shows no note before a run, none right after one (whatever the key order of the response's parameters)", async () => {
    mockApi();
    await panel({ parameters: PARAMS, initial: INITIAL });
    expect(screen.queryByTestId("sens-stale")).toBeNull();
    await run();
    await tornadoTable();
    expect(screen.queryByTestId("sens-stale")).toBeNull();
  });

  it("shows the note after the form's parameters change, keeps the results, and drops it when they change back", async () => {
    const { rerender } = await ran();
    rerender(<Nk3SensitivityPanel parameters={{ ...PARAMS, kappa: 0.5 }} initial={INITIAL} />);
    expect(screen.getByTestId("sens-stale")).toHaveTextContent(/earlier inputs/);
    expect(screen.getByTestId("sens-base")).toBeInTheDocument(); // the old results stay on screen
    rerender(same());
    expect(screen.queryByTestId("sens-stale")).toBeNull();
  });

  it.each([
    ["a", { ...PARAMS, a: 4.4 }],
    ["φ_π", { ...PARAMS, phi_pi: 0.6 }],
    ["φ_x", { ...PARAMS, phi_x: 0.2 }],
    ["β", { ...PARAMS, beta: 2.1 }],
  ])("shows the note when only %s of the form changes", async (_p, changed) => {
    const { rerender } = await ran();
    rerender(<Nk3SensitivityPanel parameters={changed} initial={INITIAL} />);
    expect(screen.getByTestId("sens-stale")).toBeTruthy();
  });

  it.each([
    ["horizon", () => H(), "13", "12"],
    ["δ", () => DELTA(), "0.3", "0.25"],
    ["range start", () => LO(), "0.6", "0.5"],
    ["range end", () => HI(), "2.6", "2.5"],
    ["number of points", () => NP(), "6", "5"],
  ])(
    "shows the note after the %s is edited, and drops it when it is typed back",
    async (_w, field, other, back) => {
      await ran();
      await type(field(), other);
      expect(screen.getByTestId("sens-stale")).toBeTruthy();
      await type(field(), back);
      expect(screen.queryByTestId("sens-stale")).toBeNull();
    },
  );

  it("shows the note after the outcome, the shock or the parameter is changed", async () => {
    await ran();
    await userEvent.selectOptions(OUTCOME(), "spectral_radius");
    expect(screen.getByTestId("sens-stale")).toBeTruthy();
    await userEvent.selectOptions(OUTCOME(), "asymptotic_half_life");
    expect(screen.queryByTestId("sens-stale")).toBeNull();
    await userEvent.selectOptions(SHOCK(), "fiscal.one_off");
    expect(screen.getByTestId("sens-stale")).toBeTruthy();
    await userEvent.selectOptions(SHOCK(), "demand.one_off");
    expect(screen.queryByTestId("sens-stale")).toBeNull();
    await userEvent.selectOptions(PARAM(), "beta");
    expect(screen.getByTestId("sens-stale")).toBeTruthy();
  });

  it("a persistent run is not stale right after it (the persistence is compared as a number)", async () => {
    mockApi(response({ preset: "monetary.persistent", persistence: 0.35 }));
    await panel({
      parameters: PARAMS,
      initial: { ...INITIAL, preset: "monetary.persistent", persistence: "0.35" },
    });
    await run();
    await tornadoTable();
    expect(screen.queryByTestId("sens-stale")).toBeNull();
    await type(RHO(), "0.4");
    expect(screen.getByTestId("sens-stale")).toBeTruthy();
  });
});

describe("Nk3SensitivityPanel: a reopened run (initial)", () => {
  const initial = {
    outcome: "cumulative_unemployment",
    preset: "monetary.persistent",
    persistence: "0.35",
    horizon: "27",
    delta: "0.15",
    sweep_parameter: "phi_x",
    lower: "0.05",
    upper: "2.5",
    n_points: "23",
  };

  it("fills every input from it and runs nothing", async () => {
    const fn = mockApi();
    await panel({ parameters: PARAMS, initial });
    expect(OUTCOME().value).toBe("cumulative_unemployment");
    expect(SHOCK().value).toBe("monetary.persistent");
    expect(RHO()).toHaveValue("0.35");
    expect(H()).toHaveValue("27");
    expect(DELTA()).toHaveValue("0.15");
    expect(PARAM().value).toBe("phi_x");
    expect(LO()).toHaveValue("0.05");
    expect(HI()).toHaveValue("2.5");
    expect(NP()).toHaveValue("23");
    expect(posts(fn)).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lets go of a failed shock library once a run is asked for", async () => {
    const fn = mockApi();
    fn.mockImplementationOnce(() =>
      Promise.resolve(new Response(JSON.stringify({ detail: "no library" }), { status: 500 })),
    );
    render(<Nk3SensitivityPanel parameters={PARAMS} initial={initial} />);
    expect(await screen.findByRole("alert")).toBeVisible();
    await run();
    await tornadoTable();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sends the reopened inputs when run", async () => {
    const fn = mockApi();
    await panel({ parameters: PARAMS, initial });
    await run();
    await tornadoTable();
    expect(bodyOf(fn)).toMatchObject({
      parameters: PARAMS,
      outcome: "cumulative_unemployment",
      preset: "monetary.persistent",
      persistence: 0.35,
      horizon: 27,
      delta: 0.15,
      sweep_parameter: "phi_x",
      lower: 0.05,
      upper: 2.5,
      n_points: 23,
    });
  });

  it("a stored run without persistence (empty text) sends null", async () => {
    const fn = mockApi();
    await panel({
      parameters: PARAMS,
      initial: { ...initial, preset: "demand.one_off", persistence: "" },
    });
    expect(screen.queryByLabelText(/^Shock persistence/)).toBeNull();
    await run();
    await tornadoTable();
    expect(bodyOf(fn)).toMatchObject({ preset: "demand.one_off", persistence: null });
  });
});
