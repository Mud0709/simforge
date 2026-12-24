/**
 * Roadmap 3.1, slice 4: the multiplier page (docs/plans/ROADMAP_3_1_PLAN.md, D8 and D10).
 *
 * Interface the builder must implement (everything the plan leaves open is fixed here):
 *
 * - `components/MultiplierLab.tsx` exports `MultiplierLab` (no props), built on `Workspace`
 *   with the five regions Parameters, Visualisation, Results, Assumptions, Validation, like
 *   `SolowLab`. The form has `aria-label="Multiplier model inputs"`, a "Run model" button, and
 *   any API error as `<p role="alert">` inside the Parameters region (beside the form).
 * - `lib/api/client.ts` exports the types `MultiplierRequest`, `MultiplierResponse`, `Equation`
 *   and `simulateMultiplier` (POST /api/v1/economy/multiplier/simulate, no `save_experiment`
 *   in the body unless the page wants it: Solow sends none). The response union in
 *   `lib/api/models.ts` and the `pages.ts` map take the model id "economy.multiplier"
 *   (page "/economy/multiplier").
 * - Economy field labels (text before the unit; matched by `^`): "MPC c", "Tax rate τ",
 *   "Import propensity m", "Autonomous consumption C̄", "Investment Ī", "Government spending Ḡ",
 *   "Exports X̄", "Lump-sum tax T̄", "Horizon". Defaults come from the API schema: 0.8, 0.2,
 *   0.1, 50, 150, 200, 0, 0 and horizon 40. Fields are text inputs built with `NumberField`.
 *   Request body: `parameters` {mpc, tax_rate, import_propensity, autonomous_consumption,
 *   investment, government_spending, exports, lump_sum_tax}, `shocks` [{kind, profile:{size,
 *   start_period, persistence}}], `horizon`; numbers as typed.
 * - Shock editor: one `<fieldset>` per shock with legend "Shock 1", "Shock 2", ... (role
 *   "group"), holding a `<select>` labelled "Kind" (option values are the API's kinds
 *   "government_spending" | "lump_sum_tax" | "private_demand") and number fields labelled
 *   "Size", "Start period" and "Persistence ρ". Default: one shock, government_spending,
 *   size 10, start 5, persistence 1 (permanent). A button "Add shock" appends a shock and is
 *   disabled at 4 shocks, where the text "At most 4 shocks" is shown; each shock has a button
 *   "Remove shock N". Client-side checks: every shock field is a finite number, start_period
 *   a whole number >= 1, persistence within 0..1, |size| <= 1e4; an invalid field is marked
 *   `aria-invalid="true"` after Run is pressed and nothing is sent. The cross-field rules
 *   (b >= 0, Y* > 0, start < horizon) belong to the server; its 422 text is shown (the
 *   e2e test relies on this for Y* <= 0).
 * - Charts (`PlotlyChart` with these exact titles, in the Visualisation region):
 *   "Output Y: with and without the change" (traces named "Without the change" and "With the change", x = periods,
 *   y = path output); "Change in output ΔY" (a trace named "Change in output" with the deviation,
 *   and, only when summary.long_run_deviation is not null, a trace whose name contains "ΔY*"
 *   with line.dash "dash" and y constant at that value); "Rounds of spending" (one trace of
 *   type "bar", x = 0..n-1, y = response.rounds; chart omitted when rounds is empty);
 *   "Budget balance" (traces "Without the change" and "With the change", y = path budget_balance).
 * - Results: `IllustrativeNote` (`components/IllustrativeNote.tsx`, prop `note`, an element
 *   with data-testid "illustrative-note" showing response.illustrative_note) comes BEFORE the
 *   summary in document order. Summary values by data-testid, written with `formatSig`
 *   (6 significant figures; null as "—"): summary-multiplier, summary-tax-multiplier,
 *   summary-long-run, summary-impact, summary-cumulative, summary-final. The CSV buttons
 *   "Download baseline and scenario paths (CSV)" and "Download rounds of spending (CSV)".
 * - Assumptions: `EquationsList` (`components/EquationsList.tsx`, prop `equations`) with E1-E6,
 *   then the `AssumptionsList`. Validation: `ChecksTable`.
 * - Reopen (`?run=`): fills every field and the shocks from the stored inputs; asks only for its result.
 *   Reference run: `ReferenceRunPanel` for model id "economy.multiplier".
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { MultiplierResponse } from "@/lib/api/client";
import { reopenLink } from "@/lib/runs/pages";
import { MultiplierLab } from "./MultiplierLab";

// Plotly needs a real browser; charts are covered by the E2E test. The mock keeps the
// traces it was handed (as JSON in an attribute) so a test can read exactly what is drawn.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, data }: { title: string; data: unknown }) => (
    <div role="img" aria-label={title} data-traces={JSON.stringify(data)} />
  ),
}));

type Trace = { name?: string; type?: string; x?: number[]; y?: number[]; line?: { dash?: string } };
const traces = (title: string): Trace[] =>
  JSON.parse(screen.getByRole("img", { name: title }).getAttribute("data-traces")!) as Trace[];
const byName = (title: string, name: string | RegExp) =>
  traces(title).find((t) => (typeof name === "string" ? t.name === name : name.test(t.name ?? "")));

// ---------- a small hand-made response (horizon 3), numbers written out by hand ----------
// c = 0.8, tau = 0.2, m = 0.1: b = 0.54, w = 0.46, k = 1/0.46, tax multiplier -0.8/0.46,
// dY* = 10/0.46 = 21.739130434782608, dY_t = 10, 15.4, 18.316 for t = 1, 2, 3.
const PERIODS = [0, 1, 2, 3];
const DEVIATION = [0, 10, 15.4, 18.316];
const BASE_Y = [869.5652173913044, 869.5652173913044, 869.5652173913044, 869.5652173913044];
const SCEN_Y = BASE_Y.map((y, i) => y + DEVIATION[i]!);
const LONG_RUN = 21.739130434782608;
const BASE_BUDGET = [
  -26.08695652173913, -26.08695652173913, -26.08695652173913, -26.08695652173913,
];
const SCEN_BUDGET = [-26.08695652173913, -34.0869565, -34.9, -35.2];
const ROUNDS = [10, 5.4, 2.916, 1.57464];

const path = (output: number[], budget: number[]) => ({
  output,
  consumption: output.map((y) => 0.5 * y),
  investment: [150, 150, 150, 150],
  government_spending: [200, 210, 210, 210],
  net_exports: output.map((y) => -0.1 * y),
  tax_revenue: output.map((y) => 0.2 * y),
  budget_balance: budget,
});

const EQUATIONS = [
  { id: "E1", text: "Y_t = C_t + I_t + G_t + X - M_t", meaning: "Output equals total spending." },
  { id: "E2", text: "C_t = C̄ + c[(1 - τ)Y_{t-1} - T_{t-1}]", meaning: "Consumption." },
  { id: "E3", text: "M_t = m·Y_{t-1}", meaning: "Imports." },
  { id: "E4", text: "Y_t = A_t + b·Y_{t-1},  b = c(1 - τ) - m", meaning: "The recurrence." },
  { id: "E5", text: "Y* = A / (1 - b),  k = 1 / (1 - b)", meaning: "Steady state." },
  { id: "E6", text: "e_t = size·ρ^(t - s) for t ≥ s, 0 before s", meaning: "The shock path." },
];

const check = (id: string, label: string, over: object) => ({
  id,
  label,
  value: 0,
  threshold: 0,
  passed: true,
  kind: "exact_identity",
  note: "",
  ...over,
});

function response(over: Record<string, unknown> = {}): MultiplierResponse {
  return {
    model: { id: "economy.multiplier", version: "1.0.0", name: "Multiplier", description: "" },
    parameters: { mpc: 0.8, tax_rate: 0.2, import_propensity: 0.1 },
    shocks: [
      { kind: "government_spending", profile: { size: 10, start_period: 1, persistence: 1 } },
    ],
    horizon: 3,
    units: { output: "model units per period" },
    periods: PERIODS,
    baseline: path(BASE_Y, BASE_BUDGET),
    scenario: path(SCEN_Y, SCEN_BUDGET),
    deviation: DEVIATION,
    budget_deviation: [0, -8, -8.8, -9.1],
    rounds: ROUNDS,
    steady_state_output: 869.5652173913044,
    summary: {
      multiplier: 2.1739130434782608,
      tax_multiplier: -1.7391304347826086,
      long_run_deviation: LONG_RUN,
      impact_multiplier: 1,
      cumulative_multiplier: 1.5,
      final_deviation: 18.316,
    },
    equations: EQUATIONS,
    assumptions: [{ id: "expenditure_lag_timing", statement: "Spending responds with a lag." }],
    illustrative_note: "Illustrative model output: not a forecast of any real economy.",
    method_note: "Exact recurrence.",
    checks: [
      check("identical_before_first_effect", "Identical before the first effect", {}),
      check("steady_state_residual", "Steady-state residual", {
        kind: "numerical_diagnostic",
        value: 1e-16,
        threshold: 1e-12,
      }),
      check("deviation_consistency", "Deviation consistency", {
        kind: "numerical_diagnostic",
        value: 2e-15,
        threshold: 1e-12,
      }),
      check("expenditure_identity", "Expenditure identity", {
        kind: "numerical_diagnostic",
        value: 3e-16,
        threshold: 1e-12,
        passed: false,
      }),
      check("distance_to_long_run", "Distance to long run", {
        kind: "informational",
        value: 0.16,
        threshold: null,
        passed: null,
      }),
    ],
    metadata: {
      run_id: "mult-run-1",
      created_at: "2026-01-01T00:00:00Z",
      input_hash: "f".repeat(64),
      output_digest: "e".repeat(64),
      simforge_version: "0.1.0",
      python_version: "3.12",
      numpy_version: "2",
      scipy_version: "1",
      platform: "test",
      elapsed_ms: 1,
      experiment_saved: true,
    },
    ...over,
  } as unknown as MultiplierResponse;
}

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** GET /experiments/<id> returns `run`; every other request is recorded and answered []. */
function mockApi(run: unknown) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      const body = /\/experiments\/[^/?]+$/.test(url) ? run : [];
      return Promise.resolve(
        new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
      );
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

const region = (name: string) => screen.getByRole("region", { name });
const clickRun = () => userEvent.click(screen.getByRole("button", { name: "Run model" }));
async function set(label: RegExp | string, value: string, within_?: HTMLElement) {
  const input = (within_ ? within(within_) : screen).getByLabelText(label);
  await userEvent.clear(input);
  await userEvent.type(input, value);
}
const shockGroup = (n: number) => screen.getByRole("group", { name: `Shock ${n}` });
const shockGroups = () => screen.getAllByRole("group", { name: /^Shock \d+$/ });

describe("MultiplierLab: the page", () => {
  it("lays out the five workspace sections before any run", () => {
    render(<MultiplierLab />);
    for (const name of ["Parameters", "Visualisation", "Results", "Assumptions", "Validation"]) {
      expect(region(name)).toBeInTheDocument();
    }
  });

  it("starts from the default economy and one permanent +10 government-spending shock", () => {
    render(<MultiplierLab />);
    for (const [label, value] of [
      [/^MPC c/, "0.8"],
      [/^Tax rate/, "0.2"],
      [/^Import propensity/, "0.1"],
      [/^Autonomous consumption/, "50"],
      [/^Investment/, "150"],
      [/^Government spending/, "200"],
      [/^Exports/, "0"],
      [/^Lump-sum tax/, "0"],
      [/^Horizon/, "40"],
    ] as const) {
      expect(screen.getByLabelText(label)).toHaveValue(value);
    }
    expect(shockGroups()).toHaveLength(1);
    const g = shockGroup(1);
    expect(within(g).getByLabelText("Kind")).toHaveValue("government_spending");
    expect(within(g).getByLabelText(/^Size/)).toHaveValue("10");
    expect(within(g).getByLabelText(/^Start period/)).toHaveValue("5");
    expect(within(g).getByLabelText(/^Persistence/)).toHaveValue("1");
  });

  it("sends the inputs and the shocks exactly as typed", async () => {
    const fetchMock = mockFetch(200, response());
    render(<MultiplierLab />);
    await set(/^MPC c/, "0.75");
    await set(/^Horizon/, "25");
    const g = shockGroup(1);
    await userEvent.selectOptions(within(g).getByLabelText("Kind"), "lump_sum_tax");
    await set(/^Size/, "-3.5", g);
    await set(/^Start period/, "7", g);
    await set(/^Persistence/, "0.5", g);
    await clickRun();
    await screen.findByTestId("summary-multiplier");

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/economy/multiplier/simulate");
    const sent = JSON.parse(init.body);
    expect(sent.parameters).toMatchObject({
      mpc: 0.75,
      tax_rate: 0.2,
      import_propensity: 0.1,
      autonomous_consumption: 50,
      investment: 150,
      government_spending: 200,
      exports: 0,
      lump_sum_tax: 0,
    });
    expect(sent.horizon).toBe(25);
    expect(sent.shocks).toEqual([
      { kind: "lump_sum_tax", profile: { size: -3.5, start_period: 7, persistence: 0.5 } },
    ]);
  });
});

describe("MultiplierLab: the default run shows every element (slice check 1)", () => {
  async function runDefault() {
    mockFetch(200, response());
    render(<MultiplierLab />);
    await clickRun();
    await screen.findByTestId("summary-multiplier");
  }

  it("draws both Y paths", async () => {
    await runDefault();
    const title = "Output Y: with and without the change";
    expect(region("Visualisation")).toContainElement(screen.getByRole("img", { name: title }));
    expect(byName(title, "Without the change")).toMatchObject({ x: PERIODS, y: BASE_Y });
    expect(byName(title, "With the change")).toMatchObject({ x: PERIODS, y: SCEN_Y });
  });

  it("draws the deviation with the long-run deviation as a dashed line", async () => {
    await runDefault();
    const title = "Change in output ΔY";
    expect(byName(title, "Change in output")).toMatchObject({ x: PERIODS, y: DEVIATION });
    const star = byName(title, /ΔY\*/);
    expect(star).toBeDefined();
    expect(star!.line?.dash).toBe("dash");
    expect(star!.y!.length).toBeGreaterThanOrEqual(2);
    expect(star!.y!.every((v) => v === LONG_RUN)).toBe(true);
  });

  it("draws the rounds of spending as bars, one per round", async () => {
    await runDefault();
    const [bars, ...rest] = traces("Rounds of spending");
    expect(rest).toEqual([]);
    expect(bars!.type).toBe("bar");
    expect(bars!.x).toEqual([0, 1, 2, 3]);
    expect(bars!.y).toEqual(ROUNDS);
  });

  it("draws the budget balance for both paths", async () => {
    await runDefault();
    const title = "Budget balance";
    expect(byName(title, "Without the change")!.y).toEqual(BASE_BUDGET);
    expect(byName(title, "With the change")!.y).toEqual(SCEN_BUDGET);
  });

  it("shows the summary after the illustrative-output note, in the Results region", async () => {
    await runDefault();
    const results = within(region("Results"));
    const note = results.getByTestId("illustrative-note");
    expect(note).toHaveTextContent(/illustrative model output/i);
    const multiplier = results.getByTestId("summary-multiplier");
    // The note comes first in the document.
    expect(
      note.compareDocumentPosition(multiplier) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // formatSig: 6 significant figures.
    expect(multiplier).toHaveTextContent("2.17391");
    expect(results.getByTestId("summary-tax-multiplier")).toHaveTextContent("-1.73913");
    expect(results.getByTestId("summary-long-run")).toHaveTextContent("21.7391");
    expect(results.getByTestId("summary-impact")).toHaveTextContent("1");
    expect(results.getByTestId("summary-cumulative")).toHaveTextContent("1.5");
    expect(results.getByTestId("summary-final")).toHaveTextContent("18.316");
    expect(
      results.getByRole("button", { name: "Download baseline and scenario paths (CSV)" }),
    ).toBeInTheDocument();
    expect(
      results.getByRole("button", { name: "Download rounds of spending (CSV)" }),
    ).toBeInTheDocument();
  });

  it("lists equations E1-E6 under Assumptions, with the model's assumptions", async () => {
    await runDefault();
    const assumptions = within(region("Assumptions"));
    for (const e of EQUATIONS) {
      const item = assumptions.getByTestId(`equation-${e.id}`);
      expect(item).toHaveTextContent(e.id);
      expect(item.textContent).toContain(e.text);
      expect(item).toHaveTextContent(e.meaning);
    }
    expect(assumptions.getAllByTestId(/^equation-E\d$/)).toHaveLength(6);
    expect(assumptions.getByText("Spending responds with a lag.")).toBeInTheDocument();
  });

  it("shows the five per-run checks with their status", async () => {
    await runDefault();
    const validation = within(region("Validation"));
    const exact = validation.getByTestId("check-identical_before_first_effect");
    expect(within(exact).getByText("Pass")).toBeInTheDocument();
    expect(within(exact).getByText("Exact identity")).toBeInTheDocument();
    expect(
      within(validation.getByTestId("check-expenditure_identity")).getByText("Fail"),
    ).toBeInTheDocument();
    expect(
      within(validation.getByTestId("check-distance_to_long_run")).getByText("Info"),
    ).toBeInTheDocument();
    for (const id of ["steady_state_residual", "deviation_consistency"]) {
      expect(validation.getByTestId(`check-${id}`)).toBeInTheDocument();
    }
  });

  it("omits the dashed ΔY* line and writes null summary values as a dash with no permanent shock", async () => {
    mockFetch(
      200,
      response({
        summary: {
          multiplier: 2.1739130434782608,
          tax_multiplier: -1.7391304347826086,
          long_run_deviation: null,
          impact_multiplier: null,
          cumulative_multiplier: null,
          final_deviation: 18.316,
        },
      }),
    );
    render(<MultiplierLab />);
    await clickRun();
    await screen.findByTestId("summary-multiplier");
    expect(byName("Change in output ΔY", /ΔY\*/)).toBeUndefined();
    for (const id of ["long-run", "impact", "cumulative"]) {
      expect(screen.getByTestId(`summary-${id}`)).toHaveTextContent("—");
    }
  });

  it("leaves out the rounds chart when there is no shock", async () => {
    mockFetch(200, response({ shocks: [], rounds: [] }));
    render(<MultiplierLab />);
    await clickRun();
    await screen.findByTestId("summary-multiplier");
    expect(screen.queryByRole("img", { name: "Rounds of spending" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Budget balance" })).toBeInTheDocument();
  });
});

describe("MultiplierLab: the shock editor (slice check 2)", () => {
  it("adds shocks up to four and refuses a fifth", async () => {
    const fetchMock = mockFetch(200, response());
    render(<MultiplierLab />);
    const add = screen.getByRole("button", { name: "Add shock" });
    expect(add).toBeEnabled();
    for (let n = 2; n <= 4; n++) {
      await userEvent.click(add);
      expect(shockGroups()).toHaveLength(n);
    }
    expect(add).toBeDisabled();
    expect(screen.getByText(/at most 4 shocks/i)).toBeInTheDocument();
    await userEvent.click(add); // a click on the disabled button changes nothing
    expect(shockGroups()).toHaveLength(4);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("removes a shock, renumbers the rest and allows adding again", async () => {
    render(<MultiplierLab />);
    const add = screen.getByRole("button", { name: "Add shock" });
    for (let n = 2; n <= 4; n++) await userEvent.click(add);
    await set(/^Size/, "7", shockGroup(2));
    await set(/^Size/, "8", shockGroup(3));
    await userEvent.click(screen.getByRole("button", { name: "Remove shock 2" }));
    expect(shockGroups()).toHaveLength(3);
    // The old shock 3 (size 8) is now shock 2.
    expect(within(shockGroup(2)).getByLabelText(/^Size/)).toHaveValue("8");
    expect(add).toBeEnabled();
  });

  it("sends every shock in the order shown", async () => {
    const fetchMock = mockFetch(200, response());
    render(<MultiplierLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add shock" }));
    const g2 = shockGroup(2);
    await userEvent.selectOptions(within(g2).getByLabelText("Kind"), "private_demand");
    await set(/^Size/, "4", g2);
    await set(/^Start period/, "2", g2);
    await set(/^Persistence/, "0", g2);
    await clickRun();
    await screen.findByTestId("summary-multiplier");
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.shocks).toEqual([
      { kind: "government_spending", profile: { size: 10, start_period: 5, persistence: 1 } },
      { kind: "private_demand", profile: { size: 4, start_period: 2, persistence: 0 } },
    ]);
  });

  it.each([
    ["persistence above 1", /^Persistence/, "1.5"],
    ["persistence below 0", /^Persistence/, "-0.1"],
    ["a start period of 0 (period 0 is the steady state)", /^Start period/, "0"],
    ["a fractional start period", /^Start period/, "2.5"],
    ["a non-numeric size", /^Size/, "abc"],
    ["a size above 10 000", /^Size/, "10001"],
  ])("refuses %s before calling the server", async (_name, label, value) => {
    const fetchMock = mockFetch(200, response());
    render(<MultiplierLab />);
    const g = shockGroup(1);
    await set(label, value, g);
    await clickRun();
    expect(within(g).getByLabelText(label)).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the server's 422 explanation beside the form, in its own words", async () => {
    mockFetch(422, {
      detail: [
        {
          loc: ["body", "parameters"],
          msg: "Value error, import_propensity m = 0.9 is above c(1 - tau) = 0.64: lower m or raise c.",
        },
      ],
    });
    render(<MultiplierLab />);
    await clickRun();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "import propensity m = 0.9 is above c(1 - tau) = 0.64: lower m or raise c.",
    );
    expect(region("Parameters")).toContainElement(alert);
  });

  it("shows a shock-level 422 (start not below the horizon) the same way", async () => {
    mockFetch(422, {
      detail: [
        {
          loc: ["body"],
          msg: "Value error, shock 0 starts at period 5, which must be below the horizon 3 so its effect is visible",
        },
      ],
    });
    render(<MultiplierLab />);
    await clickRun();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      /shock 0 starts at period 5, which must be below the horizon 3/,
    );
    expect(region("Parameters")).toContainElement(alert);
  });

  it("marks the results out of date when an input changes", async () => {
    mockFetch(200, response());
    render(<MultiplierLab />);
    await clickRun();
    await screen.findByTestId("summary-multiplier");
    await set(/^MPC c/, "0.7");
    expect(within(region("Results")).getByText(/inputs have changed/)).toBeInTheDocument();
  });
});

describe("MultiplierLab: save, reopen and reference run (slice check 3)", () => {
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
    lab: model_id.split(".")[0],
    headline: "h",
  });
  const STORED = {
    parameters: {
      mpc: 0.77,
      tax_rate: 0.23,
      import_propensity: 0.09,
      autonomous_consumption: 55,
      investment: 140,
      government_spending: 190,
      exports: 12,
      lump_sum_tax: -4,
    },
    shocks: [
      { kind: "lump_sum_tax", profile: { size: -3, start_period: 7, persistence: 0.5 } },
      { kind: "private_demand", profile: { size: 4, start_period: 2, persistence: 0 } },
    ],
    horizon: 25,
  };

  it("links a stored multiplier run to its page", () => {
    expect(reopenLink("economy.multiplier", "0123456789abcdef")).toBe(
      "/economy/multiplier?run=0123456789abcdef",
    );
  });

  it("reopens a stored run from ?run=: fills the form and the shocks, asks only for its result", async () => {
    const calls = mockApi(record("economy.multiplier", STORED));
    window.history.pushState({}, "", "/economy/multiplier?run=0123456789abcdef");
    render(<MultiplierLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    for (const [label, value] of [
      [/^MPC c/, "0.77"],
      [/^Tax rate/, "0.23"],
      [/^Import propensity/, "0.09"],
      [/^Autonomous consumption/, "55"],
      [/^Investment/, "140"],
      [/^Government spending/, "190"],
      [/^Exports/, "12"],
      [/^Lump-sum tax/, "-4"],
      [/^Horizon/, "25"],
    ] as const) {
      expect(screen.getByLabelText(label)).toHaveValue(value);
    }
    expect(shockGroups()).toHaveLength(2);
    const [g1, g2] = [shockGroup(1), shockGroup(2)];
    expect(within(g1).getByLabelText("Kind")).toHaveValue("lump_sum_tax");
    expect(within(g1).getByLabelText(/^Size/)).toHaveValue("-3");
    expect(within(g1).getByLabelText(/^Start period/)).toHaveValue("7");
    expect(within(g1).getByLabelText(/^Persistence/)).toHaveValue("0.5");
    expect(within(g2).getByLabelText("Kind")).toHaveValue("private_demand");
    expect(within(g2).getByLabelText(/^Start period/)).toHaveValue("2");
    // Its result is worked out again; no new run is made.
    expect(calls.filter((c) => c.startsWith("POST"))).toEqual([
      expect.stringMatching(/\/experiments\/0123456789abcdef\/outputs$/),
    ]);
  });

  it("refuses a run from another model", async () => {
    mockApi(record("economy.solow", { parameters: {}, policy: {}, horizon_years: 100 }));
    window.history.pushState({}, "", "/economy/multiplier?run=0123456789abcdef");
    render(<MultiplierLab />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/the Solow growth page/);
    expect(screen.getByLabelText(/^MPC c/)).toHaveValue("0.8");
  });

  it("pins the run on screen as the reference run, with ?ref= in the URL", async () => {
    mockFetch(200, response());
    render(<MultiplierLab />);
    await clickRun();
    await userEvent.click(await screen.findByRole("button", { name: "Pin as reference run" }));
    expect(new URLSearchParams(window.location.search).get("ref")).toBe("mult-run-1");
    expect(screen.getByText(/computed in this session/)).toBeInTheDocument();
  });
});
