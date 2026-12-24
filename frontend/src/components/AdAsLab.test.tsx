/**
 * Roadmap 3.2, slice 4: the AD-AS page (docs/plans/ROADMAP_3_2_PLAN.md, D6, D10, D11).
 *
 * Interface the builder must implement (everything the plan leaves open is fixed here):
 *
 * - `components/AdAsLab.tsx` exports `AdAsLab` (no props), built on `Workspace` with the five
 *   regions Parameters, Visualisation, Results, Assumptions, Validation, like `MultiplierLab`.
 *   The form has `aria-label="AD-AS model inputs"`, a "Run model" button, and any API error as
 *   `<p role="alert">` inside the Parameters region. `app/economy/ad-as/page.tsx` renders it.
 * - `lib/api/client.ts` exports `AdAsRequest`, `AdAsResponse`, `AdAsShock` and `simulateAdAs`
 *   (POST /api/v1/economy/ad-as/simulate; no `save_experiment` in the body). The response union
 *   in `lib/api/models.ts` and the `pages.ts` map take the model id "economy.ad_as" (page
 *   "/economy/ad-as"). `lib/export/tables.ts` handles it (see `tables.test.ts`).
 * - Fields (text inputs built with `NumberField`; label text before the unit, matched by `^`):
 *   "AD slope η" (default 1), "SRAS slope κ" (0.5), "Horizon" (40). Request body: `parameters`
 *   {eta, kappa}, `shocks` [{kind, profile:{size, start_period, persistence}}], `horizon`;
 *   numbers as typed.
 * - The shock list is the shared `ShockListEditor` (its own test fixes the markup) with the
 *   kinds demand | fiscal | monetary | cost_push (labels "Demand", "Fiscal", "Monetary",
 *   "Cost-push"), size bounded to +-100, start_period a whole number >= 1, persistence 0..1,
 *   at most 4 shocks, default one shock: monetary, size 5, start 5, persistence 1. An invalid
 *   shock field is marked `aria-invalid="true"` after Run is pressed and nothing is sent. The
 *   cost-push cap (rho <= 0.9), the horizon rule and the rest belong to the server: its 422 text
 *   is shown in the Parameters region (the e2e test sends a permanent cost-push shock).
 * - Under the shock editor (Parameters region), two notes: one containing the sentence
 *   "demand and fiscal shifts enter identically" (both move d_t; the label records the cause)
 *   and one containing "cost-push is an inflation shock" (s_t adds to this period's inflation).
 * - Charts (`PlotlyChart` with these exact titles, in the Visualisation region; "zero baseline"
 *   means a trace named "Without the shock" with y = 0 at every period, drawn by the page because the API
 *   does not send the baseline):
 *     "Output gap x"  traces "Without the shock" (zeros) and "With the shock"
 *        (x = periods, y = output_gap);
 *     "Price level p" traces "Without the shock" (zeros), "With the shock" (y = price)
 *        and, ALWAYS (the summary value is a number, 0 when every shock is temporary), a trace
 *        whose name contains "Δp*" with line.dash "dash" and y constant at long_run_price_change;
 *     "Inflation π" traces "Without the shock" (zeros) and "With the shock" (y = inflation);
 *     "AD-AS diagram" in the (x, p) plane, x = output gap on the horizontal axis: a trace named
 *        "LRAS" (every x = 0, at least two points); for each of the periods s_min - 1, s_min and
 *        H (s_min = the smallest start_period among the shocks; the three are distinct and
 *        sorted, a shock-free run uses H only): a trace "AD₁ (period t)" whose points all satisfy
 *        p = ad_position[t] - x/η and a trace "SRAS₁ (period t)" whose points all satisfy
 *        p = sras_position[t] + κ·x (η, κ read from the RESPONSE's parameters), each with at least
 *        two points; and a trace "Where the economy went" with x = output_gap and y = price.
 * - Results: `IllustrativeNote` BEFORE the summary in document order. Summary values by
 *   data-testid, via `formatSig` (6 significant figures, null as "—"): summary-convergence (φ),
 *   summary-half-life, summary-long-run (Δp*), summary-impact-gap, summary-impact-price,
 *   summary-final-gap, summary-final-price. The wrapper element of summary-convergence and of
 *   summary-half-life (its `parentElement`, holding the label) says "mechanism" (the plan
 *   labels both a property of the adjustment mechanism, not of this run's response). When
 *   `long_run_price_change` is 0 and no shock is permanent, the Results region says "all shocks
 *   temporary". The CSV button "Download AD-AS paths (CSV)" (table "paths").
 * - Assumptions: `EquationsList` with E1-E7, then the `AssumptionsList`. Validation: `ChecksTable`.
 * - Reopen (`?run=`) fills eta, kappa, horizon and the shocks from the stored inputs and runs
 *   nothing; a run of another model is refused. `ReferenceRunPanel` for "economy.ad_as".
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { AdAsResponse } from "@/lib/api/client";
import { reopenLink } from "@/lib/runs/pages";
import { AdAsLab } from "./AdAsLab";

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
// eta = 1, kappa = 0.5, so phi = 1/(1 + 0.5) = 2/3. One permanent monetary shock of +5 log
// points at period 2, horizon 4 (d = s = 0, m_t = 5 for t >= 2), x_0 = p_0 = 0.
// Price: p_t = phi (p_{t-1} + kappa eta m_t): p_2 = 5/3, p_3 = 25/9, p_4 = 95/27.
// Gap:  x_t = eta (m_t - p_t) (AD with d = 0): x_2 = 10/3, x_3 = 20/9, x_4 = 40/27.
// Inflation pi_t = p_t - p_{t-1}: 5/3, 10/9, 20/27. Check SRAS: p_3 = p_2 + kappa x_3 = 5/3 + 10/9.
// AD position m_t + d_t/eta = 0, 0, 5, 5, 5; SRAS position p_{t-1} (+ s_t = 0): 0, 0, 0, 5/3, 25/9.
const PERIODS = [0, 1, 2, 3, 4];
const GAP = [0, 0, 10 / 3, 20 / 9, 40 / 27];
const PRICE = [0, 0, 5 / 3, 25 / 9, 95 / 27];
const INFLATION = [0, 0, 5 / 3, 10 / 9, 20 / 27];
const AD_POS = [0, 0, 5, 5, 5];
const SRAS_POS = [0, 0, 0, 5 / 3, 25 / 9];
const ZEROS = [0, 0, 0, 0, 0];
// Summary: phi = 2/3; half-life ln 2 / ln 1.5 = 1.7095112913514547 periods; dp* = 5; impact
// x = phi eta 5 = 10/3, impact p = phi kappa eta 5 = 5/3; final x_4 = 40/27, p_4 = 95/27.
const LONG_RUN = 5;

const EQUATIONS = [
  { id: "E1", text: "x_t = d_t + η(m_t - p_t)", meaning: "Aggregate demand." },
  { id: "E2", text: "p_t = pᵉ_t + κx_t + s_t", meaning: "Short-run aggregate supply." },
  { id: "E3", text: "pᵉ_t = p_{t-1}", meaning: "Naive expectations (an assumption)." },
  { id: "E4", text: "x = 0", meaning: "Long-run aggregate supply." },
  { id: "E5", text: "p_t = φ·p_{t-1} + (1 - φ)(m_t + d_t/η) + φ·s_t", meaning: "Reduced form." },
  { id: "E6", text: "p* = m + d/η", meaning: "The long-run price level." },
  { id: "E7", text: "e_t = size·ρ^(t - s) for t ≥ s, 0 before s", meaning: "The shock path." },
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
  eta: "dimensionless",
  start_period: "period",
  output_gap: "log points",
  price: "log points",
  inflation: "log points per period",
  ad_position: "log points",
  sras_position: "log points",
};

function response(over: Record<string, unknown> = {}): AdAsResponse {
  return {
    model: { id: "economy.ad_as", version: "1.0.0", name: "AD-AS", description: "" },
    parameters: { eta: 1, kappa: 0.5 },
    shocks: [{ kind: "monetary", profile: { size: 5, start_period: 2, persistence: 1 } }],
    horizon: 4,
    units: UNITS,
    periods: PERIODS,
    output_gap: GAP,
    price: PRICE,
    inflation: INFLATION,
    ad_position: AD_POS,
    sras_position: SRAS_POS,
    summary: {
      convergence_factor: 2 / 3,
      adjustment_half_life: 1.7095112913514547,
      long_run_price_change: LONG_RUN,
      impact_output_gap: 10 / 3,
      impact_price_change: 5 / 3,
      final_output_gap: 40 / 27,
      final_price_change: 95 / 27,
    },
    equations: EQUATIONS,
    assumptions: [{ id: "naive_expectations", statement: "Expectations are naive." }],
    illustrative_note: "Illustrative model output: not a forecast of any real economy.",
    method_note: "Two contracting recurrences.",
    checks: [
      check("identical_before_first_effect", "Identical before the first shock", {}),
      check("ad_residual", "AD holds", {
        kind: "numerical_diagnostic",
        value: 0.4,
        threshold: 2,
      }),
      check("sras_residual", "SRAS holds", {
        kind: "numerical_diagnostic",
        value: 3,
        threshold: 2,
        passed: false,
      }),
      check("distance_to_long_run", "Distance to long run", {
        kind: "informational",
        value: 0.2,
        threshold: null,
        passed: null,
      }),
    ],
    metadata: {
      run_id: "adas-run-1",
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
  } as unknown as AdAsResponse;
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

describe("AdAsLab: the page", () => {
  it("lays out the five workspace sections before any run", () => {
    render(<AdAsLab />);
    for (const name of ["Parameters", "Visualisation", "Results", "Assumptions", "Validation"]) {
      expect(region(name)).toBeInTheDocument();
    }
  });

  it("starts from eta 1, kappa 0.5, horizon 40 and one permanent +5 monetary shock at 5", () => {
    render(<AdAsLab />);
    expect(screen.getByLabelText(/^AD slope/)).toHaveValue("1");
    expect(screen.getByLabelText(/^SRAS slope/)).toHaveValue("0.5");
    expect(screen.getByLabelText(/^Horizon/)).toHaveValue("40");
    expect(shockGroups()).toHaveLength(1);
    const g = shockGroup(1);
    expect(within(g).getByLabelText("Kind")).toHaveValue("monetary");
    expect(within(g).getByLabelText(/^Size/)).toHaveValue("5");
    expect(within(g).getByLabelText(/^Start period/)).toHaveValue("5");
    expect(within(g).getByLabelText(/^Persistence/)).toHaveValue("1");
  });

  it("sends the inputs and the shocks exactly as typed", async () => {
    const fetchMock = mockFetch(200, response());
    render(<AdAsLab />);
    await set(/^AD slope/, "1.5");
    await set(/^SRAS slope/, "0.25");
    await set(/^Horizon/, "25");
    const g = shockGroup(1);
    await userEvent.selectOptions(within(g).getByLabelText("Kind"), "cost_push");
    await set(/^Size/, "-3.5", g);
    await set(/^Start period/, "7", g);
    await set(/^Persistence/, "0.5", g);
    await clickRun();
    await screen.findByTestId("summary-convergence");

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/economy/ad-as/simulate");
    const sent = JSON.parse(init.body);
    expect(sent.parameters).toEqual({ eta: 1.5, kappa: 0.25 });
    expect(sent.horizon).toBe(25);
    expect(sent.shocks).toEqual([
      { kind: "cost_push", profile: { size: -3.5, start_period: 7, persistence: 0.5 } },
    ]);
  });

  it("explains, under the editor, that demand and fiscal shifts are alike and what cost-push is", () => {
    render(<AdAsLab />);
    const parameters = within(region("Parameters"));
    expect(parameters.getByText(/demand and fiscal shifts enter identically/i)).toBeInTheDocument();
    expect(parameters.getByText(/cost-push is an inflation shock/i)).toBeInTheDocument();
  });
});

describe("AdAsLab: the default run shows every element (slice check 1)", () => {
  async function runDefault(over: Record<string, unknown> = {}) {
    mockFetch(200, response(over));
    render(<AdAsLab />);
    await clickRun();
    await screen.findByTestId("summary-convergence");
  }

  it("draws x_t against the zero baseline", async () => {
    await runDefault();
    const title = "Output gap x";
    expect(region("Visualisation")).toContainElement(screen.getByRole("img", { name: title }));
    expect(byName(title, "Without the shock")).toMatchObject({ x: PERIODS, y: ZEROS });
    expect(byName(title, "With the shock")).toMatchObject({ x: PERIODS, y: GAP });
  });

  it("draws p_t against the zero baseline, with the long-run price change dashed", async () => {
    await runDefault();
    const title = "Price level p";
    expect(byName(title, "Without the shock")).toMatchObject({ x: PERIODS, y: ZEROS });
    expect(byName(title, "With the shock")).toMatchObject({ x: PERIODS, y: PRICE });
    const star = byName(title, /Δp\*/);
    expect(star).toBeDefined();
    expect(star!.line?.dash).toBe("dash");
    expect(star!.y!.length).toBeGreaterThanOrEqual(2);
    expect(star!.y!.every((v) => v === LONG_RUN)).toBe(true);
  });

  it("still draws the dashed Δp* line, at 0, when every shock is temporary", async () => {
    await runDefault({
      shocks: [{ kind: "demand", profile: { size: 5, start_period: 2, persistence: 0.5 } }],
      summary: { ...response().summary, long_run_price_change: 0 },
    });
    const star = byName("Price level p", /Δp\*/);
    expect(star!.line?.dash).toBe("dash");
    expect(star!.y!.every((v) => v === 0)).toBe(true);
    expect(screen.getByTestId("summary-long-run")).toHaveTextContent("0");
    expect(region("Results")).toHaveTextContent(/all shocks temporary/i);
  });

  it("does not say all shocks are temporary when one is permanent", async () => {
    await runDefault();
    expect(region("Results")).not.toHaveTextContent(/all shocks temporary/i);
  });

  it("draws inflation π_t against the zero baseline", async () => {
    await runDefault();
    const title = "Inflation π";
    expect(byName(title, "With the shock")).toMatchObject({ x: PERIODS, y: INFLATION });
    expect(byName(title, "Without the shock")).toMatchObject({ y: ZEROS });
  });

  it("draws the AD-AS plane: LRAS at x = 0 and the path of (x_t, p_t)", async () => {
    await runDefault();
    const title = "AD-AS diagram";
    const lras = byName(title, /^LRAS/)!;
    expect(lras.x!.length).toBeGreaterThanOrEqual(2);
    expect(lras.x!.every((v) => v === 0)).toBe(true);
    expect(new Set(lras.y).size).toBeGreaterThanOrEqual(2); // a vertical line, not a point
    expect(byName(title, "Where the economy went")).toMatchObject({ x: GAP, y: PRICE });
  });

  it("draws AD and SRAS at the period before the first shock, at the first shock and at the horizon", async () => {
    await runDefault(); // s_min = 2, H = 4: periods 1, 2, 4
    const title = "AD-AS diagram";
    const names = traces(title)
      .map((t) => t.name ?? "")
      .filter((n) => /^(AD|SRAS)[₁₂₃] \(period/.test(n))
      .sort();
    expect(names).toEqual([
      "AD₁ (period 1)",
      "AD₂ (period 2)",
      "AD₃ (period 4)",
      "SRAS₁ (period 1)",
      "SRAS₂ (period 2)",
      "SRAS₃ (period 4)",
    ]);
    // AD: p = ad_position[t] - x/eta (slope -1/eta = -1); SRAS: p = sras_position[t] + kappa x
    // (slope 0.5): every point of the drawn line lies on the line the plan describes.
    for (const t of [1, 2, 4]) {
      const ad = byName(title, new RegExp(`^AD. \\(period ${t}\\)`))!;
      const sras = byName(title, new RegExp(`^SRAS. \\(period ${t}\\)`))!;
      expect(ad.x!.length).toBeGreaterThanOrEqual(2);
      expect(sras.x!.length).toBeGreaterThanOrEqual(2);
      ad.x!.forEach((x, i) => expect(ad.y![i]!).toBeCloseTo(AD_POS[t]! - x / 1, 9));
      sras.x!.forEach((x, i) => expect(sras.y![i]!).toBeCloseTo(SRAS_POS[t]! + 0.5 * x, 9));
    }
  });

  it("takes the slopes from the response's η and κ", async () => {
    await runDefault({ parameters: { eta: 2, kappa: 0.25 } });
    const title = "AD-AS diagram";
    const ad = byName(title, "AD₃ (period 4)")!;
    const sras = byName(title, "SRAS₃ (period 4)")!;
    ad.x!.forEach((x, i) => expect(ad.y![i]!).toBeCloseTo(AD_POS[4]! - x / 2, 9));
    sras.x!.forEach((x, i) => expect(sras.y![i]!).toBeCloseTo(SRAS_POS[4]! + 0.25 * x, 9));
  });

  it("uses the earliest start period among the shocks for the plane (periods 2, 3 and 4)", async () => {
    await runDefault({
      shocks: [
        { kind: "monetary", profile: { size: 5, start_period: 3, persistence: 1 } },
        { kind: "demand", profile: { size: 2, start_period: 3, persistence: 0.5 } },
      ],
    });
    const names = traces("AD-AS diagram")
      .map((t) => t.name ?? "")
      .filter((n) => /^AD[₁₂₃] \(period/.test(n))
      .sort();
    expect(names).toEqual(["AD₁ (period 2)", "AD₂ (period 3)", "AD₃ (period 4)"]);
  });

  it("shows the summary after the illustrative-output note, in the Results region", async () => {
    await runDefault();
    const results = within(region("Results"));
    const note = results.getByTestId("illustrative-note");
    expect(note).toHaveTextContent(/illustrative model output/i);
    const first = results.getByTestId("summary-convergence");
    expect(note.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // formatSig: 6 significant figures.
    expect(first).toHaveTextContent("0.666667");
    expect(results.getByTestId("summary-half-life")).toHaveTextContent("1.70951");
    expect(results.getByTestId("summary-long-run")).toHaveTextContent("5");
    expect(results.getByTestId("summary-impact-gap")).toHaveTextContent("3.33333");
    expect(results.getByTestId("summary-impact-price")).toHaveTextContent("1.66667");
    expect(results.getByTestId("summary-final-gap")).toHaveTextContent("1.48148");
    expect(results.getByTestId("summary-final-price")).toHaveTextContent("3.51852");
  });

  it("labels φ and the half-life as properties of the adjustment mechanism", async () => {
    await runDefault();
    for (const id of ["summary-convergence", "summary-half-life"]) {
      expect(screen.getByTestId(id).parentElement).toHaveTextContent(/mechanism/i);
    }
  });

  it("offers the paths as a CSV download", async () => {
    await runDefault();
    expect(
      within(region("Results")).getByRole("button", { name: "Download AD-AS paths (CSV)" }),
    ).toBeInTheDocument();
  });

  it("lists equations E1-E7 under Assumptions, with the model's assumptions", async () => {
    await runDefault();
    const assumptions = within(region("Assumptions"));
    for (const e of EQUATIONS) {
      const item = assumptions.getByTestId(`equation-${e.id}`);
      expect(item).toHaveTextContent(e.id);
      expect(item.textContent).toContain(e.text);
      expect(item).toHaveTextContent(e.meaning);
    }
    expect(assumptions.getAllByTestId(/^equation-E\d$/)).toHaveLength(7);
    expect(assumptions.getByText("Expectations are naive.")).toBeInTheDocument();
  });

  it("shows the four per-run checks with their status", async () => {
    await runDefault();
    const validation = within(region("Validation"));
    const exact = validation.getByTestId("check-identical_before_first_effect");
    expect(within(exact).getByText("Pass")).toBeInTheDocument();
    expect(within(exact).getByText("Exact identity")).toBeInTheDocument();
    expect(
      within(validation.getByTestId("check-ad_residual")).getByText("Pass"),
    ).toBeInTheDocument();
    expect(
      within(validation.getByTestId("check-sras_residual")).getByText("Fail"),
    ).toBeInTheDocument();
    expect(
      within(validation.getByTestId("check-distance_to_long_run")).getByText("Info"),
    ).toBeInTheDocument();
  });

  it("draws the plane with H alone when there is no shock", async () => {
    await runDefault({ shocks: [] });
    const names = traces("AD-AS diagram")
      .map((t) => t.name ?? "")
      .filter((n) => /^AD[₁₂₃] \(period/.test(n));
    expect(names).toEqual(["AD₁ (period 4)"]);
  });
});

describe("AdAsLab: the shock editor on this page (slice check 2)", () => {
  it("offers the four AD-AS kinds", () => {
    render(<AdAsLab />);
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
    render(<AdAsLab />);
    const add = screen.getByRole("button", { name: "Add shock" });
    for (let n = 2; n <= 4; n++) await userEvent.click(add);
    expect(shockGroups()).toHaveLength(4);
    expect(add).toBeDisabled();
    expect(screen.getByText(/at most 4 shocks/i)).toBeInTheDocument();
    await userEvent.click(add);
    expect(shockGroups()).toHaveLength(4);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an added shock starts as the default monetary +5 at period 5", async () => {
    render(<AdAsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add shock" }));
    expect(within(shockGroup(2)).getByLabelText("Kind")).toHaveValue("monetary");
    expect(within(shockGroup(2)).getByLabelText(/^Size/)).toHaveValue("5");
  });

  it("sends every shock in the order shown", async () => {
    const fetchMock = mockFetch(200, response());
    render(<AdAsLab />);
    await userEvent.click(screen.getByRole("button", { name: "Add shock" }));
    const g2 = shockGroup(2);
    await userEvent.selectOptions(within(g2).getByLabelText("Kind"), "fiscal");
    await set(/^Size/, "4", g2);
    await set(/^Start period/, "2", g2);
    await set(/^Persistence/, "0", g2);
    await clickRun();
    await screen.findByTestId("summary-convergence");
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(sent.shocks).toEqual([
      { kind: "monetary", profile: { size: 5, start_period: 5, persistence: 1 } },
      { kind: "fiscal", profile: { size: 4, start_period: 2, persistence: 0 } },
    ]);
  });

  it.each([
    ["a size of 101 log points", /^Size/, "101"],
    ["a size of -101 log points", /^Size/, "-101"],
    ["persistence above 1", /^Persistence/, "1.5"],
    ["a start period of 0", /^Start period/, "0"],
    ["a fractional start period", /^Start period/, "2.5"],
    ["a non-numeric size", /^Size/, "abc"],
  ])("refuses %s before calling the server", async (_name, label, value) => {
    const fetchMock = mockFetch(200, response());
    render(<AdAsLab />);
    const g = shockGroup(1);
    await set(label, value, g);
    await clickRun();
    expect(within(g).getByLabelText(label)).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts a size of exactly 100", async () => {
    const fetchMock = mockFetch(200, response());
    render(<AdAsLab />);
    await set(/^Size/, "100", shockGroup(1));
    await clickRun();
    await screen.findByTestId("summary-convergence");
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).shocks[0].profile.size).toBe(100);
  });

  it("refuses an eta or kappa outside the schema's range before calling the server", async () => {
    const fetchMock = mockFetch(200, response());
    render(<AdAsLab />);
    await set(/^AD slope/, "6"); // eta in [0.1, 5]
    await clickRun();
    expect(screen.getByLabelText(/^AD slope/)).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives a shock that becomes cost-push a persistence the model accepts", async () => {
    const fetchMock = mockFetch(200, response());
    render(<AdAsLab />);
    const persistence = () => within(shockGroup(1)).getByLabelText(/^Persistence/);
    expect(persistence()).toHaveValue("1");
    await userEvent.selectOptions(within(shockGroup(1)).getByLabelText("Kind"), "cost_push");
    expect(persistence()).toHaveValue("0.5");
    // Changing one's mind puts the shock back as it was.
    await userEvent.selectOptions(within(shockGroup(1)).getByLabelText("Kind"), "demand");
    expect(persistence()).toHaveValue("1");
    await userEvent.selectOptions(within(shockGroup(1)).getByLabelText("Kind"), "cost_push");
    await clickRun();
    await screen.findByTestId("summary-convergence");
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).shocks[0]).toEqual({
      kind: "cost_push",
      profile: { size: 5, start_period: 5, persistence: 0.5 },
    });
    // An allowed value is kept, and a permanent one is refused on its own field.
    await set(/^Persistence/, "0.7", shockGroup(1));
    await userEvent.selectOptions(within(shockGroup(1)).getByLabelText("Kind"), "demand");
    await userEvent.selectOptions(within(shockGroup(1)).getByLabelText("Kind"), "cost_push");
    expect(persistence()).toHaveValue("0.7");
    await set(/^Persistence/, "1", shockGroup(1));
    await clickRun();
    expect(persistence()).toBeInvalid();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("marks the results out of date when an input changes", async () => {
    mockFetch(200, response());
    render(<AdAsLab />);
    await clickRun();
    await screen.findByTestId("summary-convergence");
    await set(/^SRAS slope/, "0.4");
    expect(within(region("Results")).getByText(/inputs have changed/)).toBeInTheDocument();
  });
});

describe("AdAsLab: save, reopen and reference run (slice check 4)", () => {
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
    parameters: { eta: 1.7, kappa: 0.3 },
    shocks: [
      { kind: "cost_push", profile: { size: -3, start_period: 7, persistence: 0.5 } },
      { kind: "fiscal", profile: { size: 4, start_period: 2, persistence: 0 } },
    ],
    horizon: 25,
  };

  it("links a stored AD-AS run to its page", () => {
    expect(reopenLink("economy.ad_as", "0123456789abcdef")).toBe(
      "/economy/ad-as?run=0123456789abcdef",
    );
  });

  it("reopens a stored run from ?run=: fills the form and the shocks, asks only for its result", async () => {
    const calls = mockApi(record("economy.ad_as", STORED));
    window.history.pushState({}, "", "/economy/ad-as?run=0123456789abcdef");
    render(<AdAsLab />);
    expect(await screen.findByText(/Loaded the inputs of run 01234567/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^AD slope/)).toHaveValue("1.7");
    expect(screen.getByLabelText(/^SRAS slope/)).toHaveValue("0.3");
    expect(screen.getByLabelText(/^Horizon/)).toHaveValue("25");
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
    mockApi(record("economy.multiplier", { parameters: {}, shocks: [], horizon: 40 }));
    window.history.pushState({}, "", "/economy/ad-as?run=0123456789abcdef");
    render(<AdAsLab />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/the Multiplier page/);
    expect(screen.getByLabelText(/^AD slope/)).toHaveValue("1");
  });

  it("pins the run on screen as the reference run, with ?ref= in the URL", async () => {
    mockFetch(200, response());
    render(<AdAsLab />);
    await clickRun();
    await userEvent.click(await screen.findByRole("button", { name: "Pin as reference run" }));
    expect(new URLSearchParams(window.location.search).get("ref")).toBe("adas-run-1");
    expect(screen.getByText(/computed in this session/)).toBeInTheDocument();
  });
});
