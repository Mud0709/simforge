/**
 * Roadmap 3.3, slice 4: the New Keynesian (IS, Phillips curve, Taylor rule) page
 * (docs/plans/ROADMAP_3_3_PLAN.md, D1-D11). Mirrors AdAsLab.test.tsx.
 *
 * Interface the builder must implement (everything the plan leaves open is fixed here):
 *
 * - `components/Nk3Lab.tsx` exports `Nk3Lab` (no props), built on `Workspace` with the five
 *   regions Parameters, Visualisation, Results, Assumptions, Validation. The form has
 *   `aria-label="NK model inputs"`, a "Run model" button, and any API error as `<p role="alert">`
 *   inside the Parameters region. `app/economy/nk3/page.tsx` renders it under the heading
 *   "New Keynesian model"; the nav link in `app/layout.tsx` reads "NK model" (after "AD-AS").
 * - `lib/api/client.ts` exports `Nk3Request`, `Nk3Response`, `Nk3Shock`, `Nk3Parameters` and
 *   `simulateNk3` (POST /api/v1/economy/nk3/simulate; no `save_experiment` in the body). The
 *   response union in `lib/api/models.ts` and the `pages.ts` map take the model id "economy.nk3"
 *   (page "/economy/nk3"). `lib/export/tables.ts` handles it (see `tables.test.ts`).
 * - Fields (text inputs built with `NumberField`; the label text comes before the unit, matched
 *   by `^`), defaults and the client-side bounds of the plan's D3:
 *     "Rate sensitivity a" (1, [0.01, 5]), "Phillips slope κ" (0.5, [0.01, 5]),
 *     "Inflation response φ_π" (0.5, [0.01, 5]), "Output response φ_x" (0.5, [0, 5]),
 *     "Okun coefficient β" (2, [0.5, 10]), "Horizon" (40, whole number in [1, 400]).
 *   Request body: `parameters` {a, kappa, phi_pi, phi_x, beta}, `shocks`
 *   [{kind, profile:{size, start_period, persistence}}], `horizon`; numbers as typed.
 * - The shock list is the shared `ShockListEditor` with the kinds demand | fiscal | monetary |
 *   cost_push (labels "Demand", "Fiscal", "Monetary", "Cost-push"), size bounded to +-100,
 *   start_period a whole number >= 1, persistence 0..1, at most 4 shocks, default one shock:
 *   demand, size 1, start 5, persistence 0.8. An invalid field is `aria-invalid="true"` after
 *   Run is pressed and nothing is sent. The cost-push cap and the stability refusal belong to the
 *   server: its 422 text is shown in the Parameters region.
 * - Under the shock editor (Parameters region): the two notes "demand and fiscal shifts enter
 *   identically" and "cost-push is an inflation shock", and the stability hint built from the
 *   FORM's current values: data-testid "stability-lhs" = formatSig(κ·a·φ_π), "stability-rhs" =
 *   formatSig(2(1 - a·φ_x)), and "stability-hint" saying "inside the stable region" when
 *   lhs < rhs, else "outside the stable region" (a hint only: the server decides; nothing is
 *   shown while an input does not parse).
 * - Charts (`PlotlyChart` with these exact titles, in the Visualisation region). Every series
 *   chart draws the zero baseline as a trace named exactly "Without the shock" (y = 0 at every
 *   period; the API does not send it; never "Baseline"):
 *     "Output gap x"         traces "Without the shock" and "With the shock" (y = output_gap);
 *     "Inflation gap π̃"     traces "Without the shock", "With the shock" (y = inflation_gap) and, ALWAYS
 *        (0 when every shock is temporary), a trace whose name contains "π̃*" with line.dash
 *        "dash" and y constant at steady_state_inflation_gap;
 *     "Real-rate gap r̃"     traces "Without the shock", "With the shock" (y = rate_gap) and, ALWAYS, a
 *        trace whose name contains "r̃*", dashed, y constant at steady_state_rate_gap;
 *     "Unemployment gap ũ"  traces "Without the shock" and "With the shock" (y = unemployment_gap);
 *     "Stability triangle" in the (a·φ_x, κ·a·φ_π) plane, read from the RESPONSE's parameters:
 *        a trace "Stable region" whose distinct points are exactly (0,0), (1,0), (0,2) (the
 *        triangle 0 < κaφ_π < 2(1 - aφ_x), a·φ_x >= 0) and a trace "Your settings" with
 *        x = [a·φ_x], y = [κ·a·φ_π].
 * - Results: `IllustrativeNote` BEFORE the summary in document order. Summary values by
 *   data-testid, via `formatSig` (6 significant figures): summary-eigenvalue-1 (λ₁),
 *   summary-eigenvalue-2 (λ₂), summary-spectral-radius, summary-stability-margin,
 *   summary-steady-inflation (π̃*), summary-steady-rate (r̃*), summary-final-output,
 *   summary-final-inflation, summary-final-rate, summary-final-unemployment, and
 *   summary-alternating with the text "yes" or "no". The wrapper element of summary-eigenvalue-1,
 *   summary-eigenvalue-2 and summary-spectral-radius (its `parentElement`, holding the label) says
 *   "mechanism" (a property of the policy rule and the economy, not of this run's shocks). When no
 *   shock has persistence 1, the Results region says "all shocks temporary". The CSV button
 *   "Download NK paths (CSV)" (table "paths").
 * - Assumptions: `EquationsList` with E1-E8, then the `AssumptionsList`. Validation: `ChecksTable`.
 * - Reopen (`?run=`) fills the five parameters, the horizon and the shocks from the stored inputs
 *   and asks only for its result; a run of another model is refused. `ReferenceRunPanel` for "economy.nk3".
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { Nk3Response } from "@/lib/api/client";
import { reopenLink } from "@/lib/runs/pages";
import { Nk3Lab } from "./Nk3Lab";
import { Nk3ImpulseLab, Nk3MonteCarloLab, Nk3SchoolsLab, Nk3SensitivityLab } from "./Nk3Studies";

// Plotly needs a real browser; charts are covered by the E2E test. The mock keeps the traces
// it was handed (as JSON in an attribute) so a test can read exactly what is drawn.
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

// ---------- a small hand-made response, numbers worked out on paper ----------
// a = 1, kappa = 0.5, phi_pi = 0.5, phi_x = 0.5, beta = 2. One permanent demand shock of +1 at
// period 2, horizon 4 (d_t = 1 for t >= 2, m = s = 0). Deviation form, all zero before period 2.
// Structural equations in order: x_t = -a r_{t-1} + d_t; pi_t = pi_{t-1} + kappa x_t;
// r_t = phi_pi pi_t + phi_x x_t; u_t = -x_t/beta.
//  t=2: x = 1,      pi = 0.5,     r = 0.25 + 0.5 = 0.75,        u = -0.5
//  t=3: x = 1-0.75 = 0.25,  pi = 0.5 + 0.125 = 0.625,   r = 0.3125 + 0.125 = 0.4375,  u = -0.125
//  t=4: x = 1-0.4375 = 0.5625, pi = 0.625 + 0.28125 = 0.90625, r = 0.453125 + 0.28125 = 0.734375,
//       u = -0.28125
// Steady state (R4): r* = D_p/a = 1, pi* = (D_p/a - M_p)/phi_pi = 2. Stability: kappa a phi_pi =
// 0.25 < 2(1 - a phi_x) = 1, margin 0.75. Eigenvalues: T = 1 - 0.25 - 0.5 = 0.25, D = -0.5, so
// lambda^2 - 0.25 lambda - 0.5 = 0, lambda = (0.25 +- sqrt(2.0625))/2 = 0.843070330817...,
// -0.593070330817... (50-digit decimal arithmetic); the larger magnitude comes first.
const PERIODS = [0, 1, 2, 3, 4];
const GAP = [0, 0, 1, 0.25, 0.5625];
const INFL = [0, 0, 0.5, 0.625, 0.90625];
const RATE = [0, 0, 0.75, 0.4375, 0.734375];
const UNEMP = [0, 0, -0.5, -0.125, -0.28125];
const ZEROS = [0, 0, 0, 0, 0];
const LAMBDA1 = 0.843070330817253582481326433525;
const LAMBDA2 = -0.593070330817253582481326433525;

const EQUATIONS = [
  { id: "E1", text: "x_t = -a·r̃_{t-1} + d_t", meaning: "IS curve." },
  { id: "E2", text: "π̃_t = π̃ᵉ_t + κ·x_t + s_t", meaning: "Phillips curve." },
  { id: "E3", text: "π̃ᵉ_t = π̃_{t-1}", meaning: "Backward-looking expectations." },
  { id: "E4", text: "r̃_t = φ_π·π̃_t + φ_x·x_t + m_t", meaning: "Taylor rule." },
  { id: "E5", text: "ũ_t = -x_t/β", meaning: "Okun's law." },
  { id: "E6", text: "0 < κ·a·φ_π < 2(1 - a·φ_x)", meaning: "The stability condition." },
  { id: "E7", text: "π̃* = (D_p/a - M_p)/φ_π", meaning: "The steady state." },
  { id: "E8", text: "e_t = size·ρ^(t - s) for t ≥ s", meaning: "The shock path." },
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

const UNITS = {
  start_period: "period",
  output_gap: "log points",
  inflation_gap: "percentage points per period",
  rate_gap: "percentage points per period",
  unemployment_gap: "percentage points",
};

function response(over: Record<string, unknown> = {}): Nk3Response {
  return {
    model: { id: "economy.nk3", version: "1.0.0", name: "NK", description: "" },
    parameters: { a: 1, kappa: 0.5, phi_pi: 0.5, phi_x: 0.5, beta: 2 },
    shocks: [{ kind: "demand", profile: { size: 1, start_period: 2, persistence: 1 } }],
    horizon: 4,
    units: UNITS,
    periods: PERIODS,
    output_gap: GAP,
    inflation_gap: INFL,
    rate_gap: RATE,
    unemployment_gap: UNEMP,
    summary: {
      eigenvalues: [LAMBDA1, LAMBDA2],
      spectral_radius: LAMBDA1,
      stability_margin: 0.75,
      alternating_mode: true,
      steady_state_inflation_gap: 2,
      steady_state_rate_gap: 1,
      final_output_gap: 0.5625,
      final_inflation_gap: 0.90625,
      final_rate_gap: 0.734375,
      final_unemployment_gap: -0.28125,
    },
    equations: EQUATIONS,
    assumptions: [{ id: "backward_expectations", statement: "Expectations are backward." }],
    illustrative_note: "Illustrative model output: not a forecast of any real economy.",
    method_note: "Two contracting recurrences.",
    checks: [
      check("identical_before_first_effect", "Steady state before the first shock", {}),
      check("is_residual", "IS holds", { kind: "numerical_diagnostic", value: 0.4, threshold: 2 }),
      check("pc_residual", "Phillips curve holds", {
        kind: "numerical_diagnostic",
        value: 3,
        threshold: 2,
        passed: false,
      }),
      check("steady_state", "Final distance from the steady state", {
        kind: "informational",
        value: 0.2,
        threshold: null,
        passed: null,
      }),
    ],
    metadata: {
      run_id: "nk3-run-1",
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
  } as unknown as Nk3Response;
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

const A = /^Rate sensitivity a/;
const KAPPA = /^Phillips slope κ/;
const PHI_PI = /^Inflation response φ_π/;
const PHI_X = /^Output response φ_x/;
const BETA = /^Okun coefficient β/;
const HORIZON = /^Horizon/;

describe("Nk3Lab: the page", () => {
  it("lays out the five workspace sections before any run", () => {
    render(<Nk3Lab />);
    for (const name of ["Parameters", "Visualisation", "Results", "Assumptions", "Validation"]) {
      expect(region(name)).toBeInTheDocument();
    }
  });

  it("starts from a 1, κ 0.5, φ_π 0.5, φ_x 0.5, β 2, horizon 40 and one demand +1 shock at 5 (ρ 0.8)", () => {
    render(<Nk3Lab />);
    expect(screen.getByLabelText(A)).toHaveValue("1");
    expect(screen.getByLabelText(KAPPA)).toHaveValue("0.5");
    expect(screen.getByLabelText(PHI_PI)).toHaveValue("0.5");
    expect(screen.getByLabelText(PHI_X)).toHaveValue("0.5");
    expect(screen.getByLabelText(BETA)).toHaveValue("2");
    expect(screen.getByLabelText(HORIZON)).toHaveValue("40");
    expect(shockGroups()).toHaveLength(1);
    const g = shockGroup(1);
    expect(within(g).getByLabelText("Kind")).toHaveValue("demand");
    expect(within(g).getByLabelText(/^Size/)).toHaveValue("1");
    expect(within(g).getByLabelText(/^Start period/)).toHaveValue("5");
    expect(within(g).getByLabelText(/^Persistence/)).toHaveValue("0.8");
  });

  it("sends the inputs and the shocks exactly as typed", async () => {
    const fetchMock = mockFetch(200, response());
    render(<Nk3Lab />);
    await set(A, "1.25");
    await set(KAPPA, "0.4");
    await set(PHI_PI, "0.3");
    await set(PHI_X, "0");
    await set(BETA, "3");
    await set(HORIZON, "25");
    const g = shockGroup(1);
    await userEvent.selectOptions(within(g).getByLabelText("Kind"), "cost_push");
    await set(/^Size/, "-3.5", g);
    await set(/^Start period/, "7", g);
    await set(/^Persistence/, "0.5", g);
    await clickRun();
    await screen.findByTestId("summary-spectral-radius");

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/economy/nk3/simulate");
    const sent = JSON.parse(init.body);
    expect(sent.parameters).toEqual({ a: 1.25, kappa: 0.4, phi_pi: 0.3, phi_x: 0, beta: 3 });
    expect(sent.horizon).toBe(25);
    expect(sent.shocks).toEqual([
      { kind: "cost_push", profile: { size: -3.5, start_period: 7, persistence: 0.5 } },
    ]);
    expect(sent).not.toHaveProperty("save_experiment");
  });

  it("explains, under the editor, that demand and fiscal shifts are alike and what cost-push is", () => {
    render(<Nk3Lab />);
    const parameters = within(region("Parameters"));
    expect(parameters.getByText(/demand and fiscal shifts enter identically/i)).toBeInTheDocument();
    expect(parameters.getByText(/cost-push is an inflation shock/i)).toBeInTheDocument();
  });

  it("shows the stability condition with the value of each side, from the form", async () => {
    render(<Nk3Lab />);
    const parameters = within(region("Parameters"));
    // kappa a phi_pi = 0.5 * 1 * 0.5 = 0.25; 2 (1 - a phi_x) = 2 (1 - 0.5) = 1.
    expect(parameters.getByTestId("stability-lhs")).toHaveTextContent("0.25");
    expect(parameters.getByTestId("stability-rhs")).toHaveTextContent("1");
    expect(parameters.getByTestId("stability-hint")).toHaveTextContent(/inside the stable region/i);
    // phi_pi = 2: kappa a phi_pi = 1 = 2 (1 - 0.5), the boundary, which the model refuses.
    await set(PHI_PI, "2");
    expect(parameters.getByTestId("stability-lhs")).toHaveTextContent(/^\D*1\D*$/);
    expect(parameters.getByTestId("stability-hint")).toHaveTextContent(
      /outside the stable region/i,
    );
    // a = 1.5, phi_x = 0.4: 2 (1 - 0.6) = 0.8 on the right.
    await set(PHI_PI, "0.5");
    await set(A, "1.5");
    await set(PHI_X, "0.4");
    expect(parameters.getByTestId("stability-rhs")).toHaveTextContent("0.8");
    expect(parameters.getByTestId("stability-lhs")).toHaveTextContent("0.375");
  });
});

describe("Nk3Lab: the default run shows every element (slice check 1)", () => {
  async function runDefault(over: Record<string, unknown> = {}) {
    mockFetch(200, response(over));
    render(<Nk3Lab />);
    await clickRun();
    await screen.findByTestId("summary-spectral-radius");
  }

  it.each([
    ["Output gap x", "With the shock", GAP],
    ["Inflation gap π̃", "With the shock", INFL],
    ["Real-rate gap r̃", "With the shock", RATE],
    ["Unemployment gap ũ", "With the shock", UNEMP],
  ])("draws %s against the zero line labelled 'Without the shock'", async (title, name, y) => {
    await runDefault();
    expect(region("Visualisation")).toContainElement(screen.getByRole("img", { name: title }));
    expect(byName(title, "Without the shock")).toMatchObject({ x: PERIODS, y: ZEROS });
    expect(byName(title, "Baseline")).toBeUndefined();
    expect(byName(title, name)).toMatchObject({ x: PERIODS, y });
  });

  it("draws π̃* and r̃* as dashed horizontal lines at their steady-state values", async () => {
    await runDefault();
    const pi = byName("Inflation gap π̃", /π̃\*/)!;
    expect(pi.line?.dash).toBe("dash");
    expect(pi.y).toEqual([2, 2, 2, 2, 2]);
    const r = byName("Real-rate gap r̃", /r̃\*/)!;
    expect(r.line?.dash).toBe("dash");
    expect(r.y).toEqual([1, 1, 1, 1, 1]);
  });

  it("still draws the dashed π̃* and r̃* lines, at 0, when every shock is temporary", async () => {
    await runDefault({
      shocks: [{ kind: "demand", profile: { size: 1, start_period: 2, persistence: 0.5 } }],
      summary: { ...response().summary, steady_state_inflation_gap: 0, steady_state_rate_gap: 0 },
    });
    expect(byName("Inflation gap π̃", /π̃\*/)!.y).toEqual(ZEROS);
    expect(byName("Real-rate gap r̃", /r̃\*/)!.y).toEqual(ZEROS);
    expect(byName("Real-rate gap r̃", /r̃\*/)!.line?.dash).toBe("dash");
    expect(within(region("Results")).getByText(/all shocks temporary/i)).toBeInTheDocument();
  });

  it("does not say all shocks are temporary when one is permanent", async () => {
    await runDefault();
    expect(within(region("Results")).queryByText(/all shocks temporary/i)).toBeNull();
  });

  it("draws the stability triangle with the current point from the response's parameters", async () => {
    // a = 2, kappa = 0.3, phi_pi = 0.4, phi_x = 0.1: a phi_x = 0.2, kappa a phi_pi = 0.24.
    await runDefault({ parameters: { a: 2, kappa: 0.3, phi_pi: 0.4, phi_x: 0.1, beta: 2 } });
    const title = "Stability triangle";
    expect(region("Visualisation")).toContainElement(screen.getByRole("img", { name: title }));
    const region_ = byName(title, "Stable region")!;
    const points = new Set(region_.x!.map((x, i) => `${x},${region_.y![i]}`));
    expect([...points].sort()).toEqual(["0,0", "0,2", "1,0"]);
    const now = byName(title, "Your settings")!;
    expect(now.x).toHaveLength(1);
    expect(now.x![0]).toBeCloseTo(0.2, 12);
    expect(now.y![0]).toBeCloseTo(0.24, 12);
  });

  it("shows the summary after the illustrative-output note, in the Results region", async () => {
    await runDefault();
    const results = within(region("Results"));
    const note = results.getByTestId("illustrative-note");
    expect(note).toHaveTextContent(/illustrative model output/i);
    const first = results.getByTestId("summary-eigenvalue-1");
    expect(note.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // formatSig: 6 significant figures (0.8430703308 and -0.5930703308 shown to 6).
    expect(first).toHaveTextContent("0.84307");
    expect(results.getByTestId("summary-eigenvalue-2")).toHaveTextContent(/^[-−]0\.59307/);
    expect(results.getByTestId("summary-spectral-radius")).toHaveTextContent("0.84307");
    expect(results.getByTestId("summary-stability-margin")).toHaveTextContent("0.75");
    expect(results.getByTestId("summary-alternating")).toHaveTextContent(/yes/i);
    expect(results.getByTestId("summary-steady-inflation")).toHaveTextContent("2");
    expect(results.getByTestId("summary-steady-rate")).toHaveTextContent("1");
    expect(results.getByTestId("summary-final-output")).toHaveTextContent("0.5625");
    expect(results.getByTestId("summary-final-inflation")).toHaveTextContent("0.90625");
    expect(results.getByTestId("summary-final-rate")).toHaveTextContent("0.734375");
    expect(results.getByTestId("summary-final-unemployment")).toHaveTextContent(/^[-−]0\.28125/);
  });

  it("says 'no' for the alternating mode when the summary says false", async () => {
    await runDefault({ summary: { ...response().summary, alternating_mode: false } });
    expect(screen.getByTestId("summary-alternating")).toHaveTextContent(/no/i);
    expect(screen.getByTestId("summary-alternating")).not.toHaveTextContent(/yes/i);
  });

  it("labels the eigenvalues and the spectral radius as properties of the mechanism", async () => {
    await runDefault();
    for (const id of ["summary-eigenvalue-1", "summary-eigenvalue-2", "summary-spectral-radius"]) {
      expect(screen.getByTestId(id).parentElement).toHaveTextContent(/mechanism/i);
    }
  });

  it("offers the paths as a CSV download", async () => {
    await runDefault();
    expect(
      within(region("Results")).getByRole("button", { name: "Download NK paths (CSV)" }),
    ).toBeInTheDocument();
  });

  it("lists equations E1-E8 under Assumptions, with the model's assumptions", async () => {
    await runDefault();
    const assumptions = within(region("Assumptions"));
    for (const e of EQUATIONS) {
      const item = assumptions.getByTestId(`equation-${e.id}`);
      expect(item).toHaveTextContent(e.id);
      expect(item.textContent).toContain(e.text);
      expect(item).toHaveTextContent(e.meaning);
    }
    expect(assumptions.getAllByTestId(/^equation-E\d$/)).toHaveLength(8);
    expect(assumptions.getByText("Expectations are backward.")).toBeInTheDocument();
  });

  it("shows the four per-run checks with their status", async () => {
    await runDefault();
    const validation = within(region("Validation"));
    const exact = validation.getByTestId("check-identical_before_first_effect");
    expect(within(exact).getByText("Pass")).toBeInTheDocument();
    expect(within(exact).getByText("Exact identity")).toBeInTheDocument();
    expect(
      within(validation.getByTestId("check-is_residual")).getByText("Pass"),
    ).toBeInTheDocument();
    expect(
      within(validation.getByTestId("check-pc_residual")).getByText("Fail"),
    ).toBeInTheDocument();
    expect(
      within(validation.getByTestId("check-steady_state")).getByText("Info"),
    ).toBeInTheDocument();
  });
});

describe("Nk3Lab: the shock editor and the inputs on this page (slice check 2)", () => {
  it("offers the four kinds", () => {
    render(<Nk3Lab />);
    const options = within(within(shockGroup(1)).getByLabelText("Kind")).getAllByRole("option");
    expect(options.map((o) => (o as HTMLOptionElement).value)).toEqual([
      "demand",
      "fiscal",
      "monetary",
      "cost_push",
    ]);
  });

  it("adds shocks up to four and refuses a fifth", async () => {
    const fetchMock = mockFetch(200, response());
    render(<Nk3Lab />);
    const add = screen.getByRole("button", { name: "Add shock" });
    for (let n = 2; n <= 4; n++) await userEvent.click(add);
    expect(shockGroups()).toHaveLength(4);
    expect(add).toBeDisabled();
    expect(screen.getByText(/at most 4 shocks/i)).toBeInTheDocument();
    await userEvent.click(add);
    expect(shockGroups()).toHaveLength(4);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an added shock starts as the default demand +1 at period 5, persistence 0.8", async () => {
    render(<Nk3Lab />);
    await userEvent.click(screen.getByRole("button", { name: "Add shock" }));
    expect(within(shockGroup(2)).getByLabelText("Kind")).toHaveValue("demand");
    expect(within(shockGroup(2)).getByLabelText(/^Size/)).toHaveValue("1");
    expect(within(shockGroup(2)).getByLabelText(/^Persistence/)).toHaveValue("0.8");
  });

  it("sends every shock in the order shown", async () => {
    const fetchMock = mockFetch(200, response());
    render(<Nk3Lab />);
    await userEvent.click(screen.getByRole("button", { name: "Add shock" }));
    const g2 = shockGroup(2);
    await userEvent.selectOptions(within(g2).getByLabelText("Kind"), "fiscal");
    await set(/^Size/, "4", g2);
    await set(/^Start period/, "2", g2);
    await set(/^Persistence/, "0", g2);
    await clickRun();
    await screen.findByTestId("summary-spectral-radius");
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.shocks).toEqual([
      { kind: "demand", profile: { size: 1, start_period: 5, persistence: 0.8 } },
      { kind: "fiscal", profile: { size: 4, start_period: 2, persistence: 0 } },
    ]);
  });

  it.each([
    ["a size of 101", /^Size/, "101"],
    ["a size of -101", /^Size/, "-101"],
    ["persistence above 1", /^Persistence/, "1.5"],
    ["a start period of 0", /^Start period/, "0"],
    ["a fractional start period", /^Start period/, "2.5"],
    ["a non-numeric size", /^Size/, "abc"],
  ])("refuses %s before calling the server", async (_name, label, value) => {
    const fetchMock = mockFetch(200, response());
    render(<Nk3Lab />);
    const g = shockGroup(1);
    await set(label, value, g);
    await clickRun();
    expect(within(g).getByLabelText(label)).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a = 0.001 (below 0.01)", A, "0.001"],
    ["a = 6 (above 5)", A, "6"],
    ["κ = 0 (below 0.01)", KAPPA, "0"],
    ["φ_π = 0 (a unit root: below 0.01)", PHI_PI, "0"],
    ["φ_π = 5.5 (above 5)", PHI_PI, "5.5"],
    ["φ_x = -0.1 (below 0)", PHI_X, "-0.1"],
    ["β = 0.4 (below 0.5)", BETA, "0.4"],
    ["β = 11 (above 10)", BETA, "11"],
    ["a horizon of 401", HORIZON, "401"],
    ["a fractional horizon", HORIZON, "10.5"],
  ])("refuses %s before calling the server", async (_name, label, value) => {
    const fetchMock = mockFetch(200, response());
    render(<Nk3Lab />);
    await set(label, value);
    await clickRun();
    expect(screen.getByLabelText(label)).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts φ_x = 0 and a size of exactly 100 (the closed ends of their ranges)", async () => {
    const fetchMock = mockFetch(200, response());
    render(<Nk3Lab />);
    await set(PHI_X, "0");
    await set(/^Size/, "100", shockGroup(1));
    await clickRun();
    await screen.findByTestId("summary-spectral-radius");
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.parameters.phi_x).toBe(0);
    expect(sent.shocks[0].profile.size).toBe(100);
  });

  it("marks the results out of date when an input changes", async () => {
    mockFetch(200, response());
    render(<Nk3Lab />);
    await clickRun();
    await screen.findByTestId("summary-spectral-radius");
    await set(KAPPA, "0.4");
    expect(within(region("Results")).getByText(/inputs have changed/)).toBeInTheDocument();
  });
});

describe("Nk3Lab: the server's refusal (slice check 3)", () => {
  it("shows the 422 for phi_pi = 2 beside the form, in its own words, and draws no chart", async () => {
    const fetchMock = mockFetch(422, {
      detail:
        "unstable: κ·a·φ_π = 1.0 is not below 2(1 - a·φ_x) = 1.0; the policy rule overshoots " +
        "and the oscillation grows. Lower φ_π or φ_x (or κ or a)",
    });
    render(<Nk3Lab />);
    await set(PHI_PI, "2"); // inside the client's range [0.01, 5]: the stability call is the server's
    await clickRun();
    const alert = await screen.findByRole("alert");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).parameters.phi_pi).toBe(2);
    expect(alert).toHaveTextContent(/unstable: κ·a·φ_π = 1\.0 is not below 2\(1 - a·φ_x\) = 1\.0/);
    expect(region("Parameters")).toContainElement(alert);
    expect(screen.queryByRole("img", { name: "Output gap x" })).toBeNull();
    expect(screen.queryByTestId("summary-spectral-radius")).toBeNull();
  });

  it("marks a permanent cost-push shock on its own field and sends nothing", async () => {
    const fetchMock = mockFetch(200, {});
    render(<Nk3Lab />);
    await userEvent.selectOptions(within(shockGroup(1)).getByLabelText("Kind"), "cost_push");
    await set(/^Persistence/, "1", shockGroup(1));
    await clickRun();
    expect(within(shockGroup(1)).getByLabelText(/^Persistence/)).toBeInvalid();
    expect(within(shockGroup(1)).getByText("Must be ≤ 0.9")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Nk3Lab: save, reopen and reference run (slice check 4)", () => {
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
    parameters: { a: 1.4, kappa: 0.3, phi_pi: 0.8, phi_x: 0.2, beta: 3 },
    shocks: [
      { kind: "cost_push", profile: { size: -3, start_period: 7, persistence: 0.5 } },
      { kind: "fiscal", profile: { size: 4, start_period: 2, persistence: 0 } },
    ],
    horizon: 25,
  };

  it("links a stored NK run to its page", () => {
    expect(reopenLink("economy.nk3", "0123456789abcdef")).toBe("/economy/nk3?run=0123456789abcdef");
  });

  it("reopens a stored run from ?run=: fills the form and the shocks, asks only for its result", async () => {
    const calls = mockApi(record("economy.nk3", STORED));
    window.history.pushState({}, "", "/economy/nk3?run=0123456789abcdef");
    render(<Nk3Lab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    expect(screen.getByLabelText(A)).toHaveValue("1.4");
    expect(screen.getByLabelText(KAPPA)).toHaveValue("0.3");
    expect(screen.getByLabelText(PHI_PI)).toHaveValue("0.8");
    expect(screen.getByLabelText(PHI_X)).toHaveValue("0.2");
    expect(screen.getByLabelText(BETA)).toHaveValue("3");
    expect(screen.getByLabelText(HORIZON)).toHaveValue("25");
    expect(shockGroups()).toHaveLength(2);
    const [g1, g2] = [shockGroup(1), shockGroup(2)];
    expect(within(g1).getByLabelText("Kind")).toHaveValue("cost_push");
    expect(within(g1).getByLabelText(/^Size/)).toHaveValue("-3");
    expect(within(g1).getByLabelText(/^Start period/)).toHaveValue("7");
    expect(within(g1).getByLabelText(/^Persistence/)).toHaveValue("0.5");
    expect(within(g2).getByLabelText("Kind")).toHaveValue("fiscal");
    expect(within(g2).getByLabelText(/^Start period/)).toHaveValue("2");
    // Its result is worked out again; no new run is made.
    expect(calls.filter((c) => c.startsWith("POST"))).toEqual([
      expect.stringMatching(/\/experiments\/0123456789abcdef\/outputs$/),
    ]);
  });

  it("refuses a run from another model", async () => {
    mockApi(record("economy.ad_as", { parameters: {}, shocks: [], horizon: 40 }));
    window.history.pushState({}, "", "/economy/nk3?run=0123456789abcdef");
    render(<Nk3Lab />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/the AD-AS page/);
    expect(screen.getByLabelText(A)).toHaveValue("1");
  });

  it("reopens an impulse-response run: parameters in the form, preset, persistence and horizon in the panel", async () => {
    const library = [
      {
        id: "demand.one_off",
        kind: "demand",
        profile: "one_off",
        name: "Demand one-off",
        description: "d",
      },
      {
        id: "cost_push.persistent",
        kind: "cost_push",
        profile: "persistent",
        name: "Cost-push persistent",
        description: "c",
      },
    ];
    const irf = record("economy.nk3.impulse_responses", {
      parameters: { a: 1.2, kappa: 0.4, phi_pi: 0.7, phi_x: 0.3, beta: 2.5 },
      preset: "cost_push.persistent",
      persistence: 0.35,
      horizon: 27,
    });
    const methods: string[] = [];
    const fn = vi.fn((url: string, init?: RequestInit) => {
      methods.push(`${init?.method ?? "GET"} ${url.split("/").at(-1)}`);
      const body = url.endsWith("/impulse-responses/library")
        ? library
        : /\/experiments\/[^/?]+$/.test(url)
          ? irf
          : [];
      return Promise.resolve(
        new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
      );
    });
    vi.stubGlobal("fetch", fn);
    window.history.pushState({}, "", "/economy/nk3/impulse-responses?run=0123456789abcdef");
    render(<Nk3ImpulseLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    expect(screen.getByLabelText(A)).toHaveValue("1.2");
    expect(screen.getByLabelText(BETA)).toHaveValue("2.5");
    // Scoped to the impulse panel: the schools panel (3.5) lists the same presets.
    const panel = screen.getByRole("region", { name: "Impulse responses" });
    await within(panel).findByRole("option", { name: "Cost-push persistent" });
    expect(screen.getByLabelText("Shock preset")).toHaveValue("cost_push.persistent");
    expect(within(panel).getByLabelText(/^Persistence ρ/)).toHaveValue("0.35");
    expect(screen.getByLabelText(/^Horizon/)).toHaveValue("27");
    expect(methods.filter((m) => m.startsWith("POST"))).toEqual(["POST outputs"]);
  });

  it("reopens a schools run: preset, persistence and horizon in the Schools panel", async () => {
    // Roadmap 3.5 (plan D6, slice 3): a schools run stores only {preset, persistence, horizon};
    // the three sets supply the parameters.
    // monetary.persistent, 0.45 and 23 are values no other test here uses.
    const library = [
      {
        id: "demand.one_off",
        kind: "demand",
        profile: "one_off",
        name: "Demand one-off",
        description: "d",
      },
      {
        id: "monetary.persistent",
        kind: "monetary",
        profile: "persistent",
        name: "Monetary persistent",
        description: "m",
      },
    ];
    const schools = record("economy.nk3.schools", {
      preset: "monetary.persistent",
      persistence: 0.45,
      horizon: 23,
    });
    const methods: string[] = [];
    const fn = vi.fn((url: string, init?: RequestInit) => {
      methods.push(`${init?.method ?? "GET"} ${url.split("/").at(-1)}`);
      const body = url.endsWith("/impulse-responses/library")
        ? library
        : /\/experiments\/[^/?]+$/.test(url)
          ? schools
          : [];
      return Promise.resolve(
        new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
      );
    });
    vi.stubGlobal("fetch", fn);
    window.history.pushState({}, "", "/economy/nk3/schools?run=0123456789abcdef");
    render(<Nk3SchoolsLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "Schools of thought" });
    await within(panel).findByRole("option", { name: "Monetary persistent" });
    expect(within(panel).getByLabelText("Shock for the three sets")).toHaveValue(
      "monetary.persistent",
    );
    expect(within(panel).getByLabelText(/^Persistence/)).toHaveValue("0.45");
    expect(within(panel).getByLabelText(/^(?!Slider).*horizon/i)).toHaveValue("23");
    // The three sets supply the parameters, so the page has no form for them.
    expect(screen.queryByLabelText(A)).not.toBeInTheDocument();
    expect(methods.filter((m) => m.startsWith("POST"))).toEqual(["POST outputs"]);
  });

  it("reopens a Monte Carlo run: parameters in the NK form, shocks, paths, horizon and seed in the Monte Carlo panel, only its result asked for", async () => {
    // Roadmap 3.6 (plan D1, slice 3): a Monte Carlo run stores the NK parameters, the random
    // shocks, the horizon, N and the seed. The values below are used by no other test here
    // (kappa a phi_pi = 0.2616 < 2 (1 - a phi_x) = 1.425, so they are stable).
    const mc = record("economy.nk3.monte_carlo", {
      parameters: { a: 1.15, kappa: 0.35, phi_pi: 0.65, phi_x: 0.25, beta: 2.4 },
      shocks: [
        { kind: "fiscal", persistence: 0.55, sigma: 1.35 },
        { kind: "monetary", persistence: 0.35, sigma: 0.45 },
      ],
      horizon: 21,
      n_paths: 350,
      seed: 271828,
    });
    const calls = mockApi(mc);
    window.history.pushState({}, "", "/economy/nk3/monte-carlo?run=0123456789abcdef");
    render(<Nk3MonteCarloLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    // The NK form holds the stored parameters.
    expect(screen.getByLabelText(A)).toHaveValue("1.15");
    expect(screen.getByLabelText(KAPPA)).toHaveValue("0.35");
    expect(screen.getByLabelText(PHI_PI)).toHaveValue("0.65");
    expect(screen.getByLabelText(PHI_X)).toHaveValue("0.25");
    expect(screen.getByLabelText(BETA)).toHaveValue("2.4");
    // The panel holds the random shocks, N, horizon and seed.
    const panel = screen.getByRole("region", { name: "Monte Carlo" });
    const g1 = within(panel).getByRole("group", { name: "Random shock 1" });
    const g2 = within(panel).getByRole("group", { name: "Random shock 2" });
    expect(within(g1).getByLabelText(/^Kind/)).toHaveValue("fiscal");
    expect(within(g1).getByLabelText(/^Persistence/)).toHaveValue("0.55");
    expect(within(g1).getByLabelText(/^Standard deviation/)).toHaveValue("1.35");
    expect(within(g2).getByLabelText(/^Kind/)).toHaveValue("monetary");
    expect(within(g2).getByLabelText(/^Persistence/)).toHaveValue("0.35");
    expect(within(g2).getByLabelText(/^Standard deviation/)).toHaveValue("0.45");
    expect(within(panel).getByLabelText(/^Number of paths/)).toHaveValue("350");
    expect(within(panel).getByLabelText(/^Horizon/)).toHaveValue("21");
    expect(within(panel).getByLabelText(/^Seed/)).toHaveValue("271828");
    // Its result is worked out again; no new run is made.
    expect(calls.filter((c) => c.startsWith("POST"))).toEqual([
      expect.stringMatching(/\/experiments\/0123456789abcdef\/outputs$/),
    ]);
  });

  it("reopens a sensitivity run: parameters in the NK form, outcome, shock, horizon, delta and sweep in the Sensitivity panel, only its result asked for", async () => {
    // Roadmap 3.7 (plan D7, slice 3): a sensitivity run stores the NK parameters, the outcome, the
    // preset, persistence, horizon, delta and the sweep (parameter, range, points). The values
    // below are used by no other test here (kappa a phi_pi = 0.2616 < 2 (1 - a phi_x) = 1.425, so
    // they are stable).
    const library = [
      {
        id: "demand.one_off",
        kind: "demand",
        profile: "one_off",
        name: "Demand one-off",
        description: "d",
      },
      {
        id: "monetary.persistent",
        kind: "monetary",
        profile: "persistent",
        name: "Monetary persistent",
        description: "m",
      },
    ];
    const sens = record("economy.nk3.sensitivity", {
      parameters: { a: 1.15, kappa: 0.35, phi_pi: 0.65, phi_x: 0.25, beta: 2.4 },
      outcome: "cumulative_output",
      preset: "monetary.persistent",
      persistence: 0.35,
      horizon: 27,
      delta: 0.15,
      sweep_parameter: "phi_pi",
      lower: 0.2,
      upper: 3.5,
      n_points: 23,
    });
    const methods: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        methods.push(`${init?.method ?? "GET"} ${url.split("/").at(-1)}`);
        const body = url.endsWith("/impulse-responses/library")
          ? library
          : /\/experiments\/[^/?]+$/.test(url)
            ? sens
            : [];
        return Promise.resolve(
          new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
        );
      }),
    );
    window.history.pushState({}, "", "/economy/nk3/sensitivity?run=0123456789abcdef");
    render(<Nk3SensitivityLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    // The NK form holds the stored parameters.
    expect(screen.getByLabelText(A)).toHaveValue("1.15");
    expect(screen.getByLabelText(KAPPA)).toHaveValue("0.35");
    expect(screen.getByLabelText(PHI_PI)).toHaveValue("0.65");
    expect(screen.getByLabelText(PHI_X)).toHaveValue("0.25");
    expect(screen.getByLabelText(BETA)).toHaveValue("2.4");
    // The panel holds the outcome, the shock, the horizon, delta and the sweep.
    const panel = screen.getByRole("region", { name: "Sensitivity" });
    await within(panel).findByRole("option", { name: "Monetary persistent" });
    expect(within(panel).getByLabelText("Outcome")).toHaveValue("cumulative_output");
    expect(within(panel).getByLabelText("Shock")).toHaveValue("monetary.persistent");
    expect(within(panel).getByLabelText(/^Shock persistence/)).toHaveValue("0.35");
    expect(within(panel).getByLabelText(/^Horizon/)).toHaveValue("27");
    expect(within(panel).getByLabelText(/^Tornado change/)).toHaveValue("0.15");
    expect(within(panel).getByLabelText("Parameter to sweep")).toHaveValue("phi_pi");
    expect(within(panel).getByLabelText(/^Sweep from/)).toHaveValue("0.2");
    expect(within(panel).getByLabelText(/^Sweep to/)).toHaveValue("3.5");
    expect(within(panel).getByLabelText(/^Sweep points/)).toHaveValue("23");
    expect(methods.filter((m) => m.startsWith("POST"))).toEqual(["POST outputs"]);
  });

  it("pins the run on screen as the reference run, with ?ref= in the URL", async () => {
    mockFetch(200, response());
    render(<Nk3Lab />);
    await clickRun();
    await userEvent.click(await screen.findByRole("button", { name: "Pin as reference run" }));
    expect(new URLSearchParams(window.location.search).get("ref")).toBe("nk3-run-1");
    expect(screen.getByText(/computed in this session/)).toBeInTheDocument();
  });
});

describe("Nk3Lab: the two plain settings", () => {
  const event = () => screen.getByLabelText("What happens?");
  const tough = () => screen.getByLabelText("How tough is the bank on inflation?");

  it("starts on the default shock, with every other setting folded away", () => {
    render(<Nk3Lab />);
    expect(event()).toHaveDisplayValue("People spend more");
    expect(tough()).toHaveValue("0.5");
    expect(screen.getByText("All settings").closest("details")).not.toHaveAttribute("open");
  });

  it("sets the same shock as the list below, inside the cost-push limit", async () => {
    render(<Nk3Lab />);
    await set(/^Persistence ρ/, "1", shockGroup(1));
    await userEvent.selectOptions(event(), "Firms' costs jump");
    expect(within(shockGroup(1)).getByLabelText("Kind")).toHaveValue("cost_push");
    expect(within(shockGroup(1)).getByLabelText(/^Persistence ρ/)).toHaveValue("0.5");
    await userEvent.selectOptions(event(), "People spend less");
    expect(within(shockGroup(1)).getByLabelText(/^Size/)).toHaveValue("-1");
  });

  it("says when the shocks below are not one of its events", async () => {
    render(<Nk3Lab />);
    await userEvent.click(screen.getByRole("button", { name: "Add shock" }));
    expect(event()).toHaveDisplayValue("Your own, set below");
  });

  it("moves φ_π and says what that means", () => {
    render(<Nk3Lab />);
    fireEvent.change(tough(), { target: { value: "1.5" } });
    expect(screen.getByLabelText(PHI_PI)).toHaveValue("1.5");
    expect(tough()).toHaveAccessibleDescription(
      "When inflation is 1 point above target, the bank raises the real interest rate by 1.5 points.",
    );
  });

  it("warns beside the slider when the economy would never settle", async () => {
    render(<Nk3Lab />);
    await set(PHI_X, "0.8"); // 0.25 < 2(1 − 0.8) = 0.4
    expect(tough()).not.toHaveAccessibleDescription(/never die down/);
    await set(PHI_X, "0.9"); // 0.25 > 0.2
    expect(tough()).toHaveAccessibleDescription(/never die down/);
  });
});
