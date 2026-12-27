/**
 * Roadmap 3.4, slice 3: the "Impulse responses" panel on /economy/nk3
 * (docs/plans/ROADMAP_3_4_PLAN.md, D2-D6; slice 3 acceptance). Mirrors AngleSweepPanel.test.tsx.
 *
 * Interface the builder must implement (everything the plan leaves open is fixed here):
 *
 * - `lib/api/client.ts` exports the types `ImpulseRequest`, `ImpulseResponse`, `ImpulseSummary`,
 *   `SeriesMetrics` (aliases of the generated schemas), `ImpulseLibraryEntry` =
 *   {id, kind, profile, name, description} and two functions: `getImpulseLibrary()` (GET
 *   /api/v1/economy/nk3/impulse-responses/library, a JSON array) and
 *   `runImpulseResponses(body: ImpulseRequest)` (POST .../impulse-responses/simulate).
 *   The response union in `lib/api/models.ts` takes the model id "economy.nk3.impulse_responses",
 *   `lib/runs/pages.ts` maps it to "/economy/nk3", `lib/export/tables.ts` handles it (see
 *   `tables.test.ts`), and `lib/reference/compare.ts` gives it stored fields (see
 *   `e2e/stored-fields.spec.ts`).
 * - `components/Nk3ImpulsePanel.tsx` exports `Nk3ImpulsePanel` with ONE prop,
 *   `parameters: Nk3Parameters` (the five numbers of the NK form on the page: a, kappa, phi_pi,
 *   phi_x, beta), sent unchanged as `parameters` in the request. `Nk3Lab` (or the page) renders it
 *   OUTSIDE the five Workspace regions, so the existing Visualisation-region chart counts in
 *   `e2e/nk3.spec.ts` stay 5, and it draws no chart and no "Showing run" status before its own
 *   Run. NOTE: `Nk3Lab.test.tsx` answers every fetch with ONE shared `Response`; a library fetch
 *   on mount there would consume it, so wire the panel so those tests stay green.
 * - The panel is `<section aria-label="Impulse responses">` (role region) with an h2 "Impulse
 *   responses". On mount it GETs the library. Controls (text inputs are `NumberField`s; the label
 *   text comes before the unit, matched by `^`):
 *     select "Shock preset": one `<optgroup label=K>` per kind in order of first appearance in the
 *       library, K one of "Demand", "Fiscal", "Monetary", "Cost-push"; one `<option value=id>`
 *       (text = `name`) per library entry, in library order, and nothing else (never hard-coded).
 *       Selected at first: "demand.one_off" if the library has it, else the first entry.
 *     text input "Persistence ρ": rendered ONLY while the selected entry has profile "persistent";
 *       default "0.5"; client bounds [0, 0.95], and [0, 0.9] when kind is "cost_push".
 *     text input "Horizon": default "40", whole number in [2, 400].
 *     button "Run impulse responses".
 *   An invalid field is `aria-invalid="true"` after Run is pressed and nothing is sent.
 *   Request body: `{parameters, preset, persistence, horizon}`; `persistence` is the typed number
 *   for a persistent preset and absent or null otherwise; `horizon` a number. (`save_experiment`
 *   is not asserted.) The server's 422 text is shown as `<p role="alert">` in the panel.
 * - After a run, in the panel:
 *     `IllustrativeNote` (data-testid "illustrative-note") BEFORE the metrics table in document
 *       order; text containing "a shock of size A gives A times these responses" (any case).
 *     Four `PlotlyChart`s titled exactly "Output gap response x", "Inflation gap response π̃",
 *       "Real-rate gap response r̃", "Unemployment gap response ũ"; each has the traces
 *       "Without the shock" (y = 0 at every lag; never sent by the API) and a series trace named
 *       "x", "π̃", "r̃", "ũ" respectively; x = `lags` for both.
 *     `<table aria-label="Impulse response metrics">`; for series S in output_gap, inflation_gap,
 *       rate_gap, unemployment_gap the cells data-testid `metric-S-peak_lag`, `metric-S-peak_value`,
 *       `metric-S-half_life`, `metric-S-cumulative`, `metric-S-steady_state`, all via `formatSig`
 *       (6 significant figures); a null half-life shows "—" in `metric-S-half_life` and its
 *       `half_life_reason` text somewhere in the table. Column header texts contain, in order,
 *       "Peak lag", "Peak value", "Half-life", "Cumulative", "Long-run".
 *     Labels in the region: "measured within the horizon" (half-life and cumulative), and
 *       data-testid "asymptotic-half-life" showing `formatSig(asymptotic_half_life)` (or "—" when
 *       null) whose parent element's text contains "asymptotic".
 *     Sacrifice ratio, data-testid "sacrifice-ratio" (the whole line):
 *       SR non-null and preset not cost_push.persistent: contains "1/κ = <formatSig(1/κ)>" and
 *         "proved for this preset" (D5; κ from the RESPONSE's parameters), and
 *         data-testid "sacrifice-ratio-value" = formatSig(SR);
 *       SR null: contains `sacrifice_ratio_reason` and not "proved", value cell "—";
 *       cost_push.persistent (the s-term differs from 1/κ): never claims "1/κ =" or "proved".
 *     While the SELECTED preset has kind "fiscal" (before or after a run) the text "same channel
       as demand in this model" (any case) is shown, and not for other kinds.
 *     `ChecksTable` (data-testid check-<id>), `EquationsList` (equation-<id>) and the
 *       `sacrifice_ratio_note`.
 *     The CSV button "Download impulse responses (CSV)" (table "paths", see `tables.test.ts`).
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { ImpulseResponse, Nk3Parameters } from "@/lib/api/client";
import { Nk3ImpulsePanel } from "./Nk3ImpulsePanel";
import { typed } from "./typed.fixture";

// Plotly needs a real browser; charts are covered by the E2E test. The mock keeps the traces it
// was handed (as JSON in an attribute) so a test can read exactly what is drawn.
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, data }: { title: string; data: unknown }) => (
    <div role="img" aria-label={title} data-traces={JSON.stringify(data)} />
  ),
}));

type Trace = { name?: string; x?: number[]; y?: number[] };
const traces = (title: string): Trace[] =>
  JSON.parse(screen.getByRole("img", { name: title }).getAttribute("data-traces")!) as Trace[];

const PARAMS: Nk3Parameters = { a: 1, kappa: 0.5, phi_pi: 0.5, phi_x: 0.5, beta: 2 };

// The 11 presets of plan D2 (no cost_push.permanent), written by hand; names are display text.
const KINDS = ["demand", "fiscal", "monetary", "cost_push"] as const;
const PROFILES = ["one_off", "persistent", "permanent"] as const;
const LIBRARY = KINDS.flatMap((kind) =>
  PROFILES.filter((p) => !(kind === "cost_push" && p === "permanent")).map((profile) => ({
    id: `${kind}.${profile}`,
    kind,
    profile,
    name: `${kind} ${profile} name`,
    description: `${kind} ${profile} description`,
  })),
);

// A small hand-made response (display only; the numbers are not computed by any model): horizon 3,
// lags 0..2. All values are chosen so formatSig shows them exactly.
const LAGS = [0, 1, 2];
const GAP_X = [0, -1, -0.5];
const GAP_PI = [0, -0.25, -0.5];
const GAP_R = [0.25, 0.125, 0.0625];
const GAP_U = [0, 0.5, 0.25];
const series = (peakLag: number, peakValue: number, over: object = {}) => ({
  steady_state: 0,
  peak_lag: peakLag,
  peak_value: peakValue,
  half_life: 1,
  half_life_reason: null,
  cumulative: -1.5,
  ...over,
});

const CHECKS = [
  {
    id: "is_residual",
    label: "IS residual",
    value: 0,
    threshold: 1e-12,
    passed: true,
    kind: "exact_identity",
    note: "IS note",
  },
];

function response(over: Record<string, unknown> = {}): ImpulseResponse {
  return {
    model: {
      id: "economy.nk3.impulse_responses",
      version: "1.0.0",
      name: "NK IRF",
      description: "",
    },
    metadata: { run_id: "0123abcd-0000-0000-0000-000000000000" },
    parameters: PARAMS,
    preset: "monetary.one_off",
    shock: { kind: "monetary", profile: { size: 1, start_period: 1, persistence: 0 } },
    horizon: 3,
    lags: LAGS,
    output_gap: GAP_X,
    inflation_gap: GAP_PI,
    rate_gap: GAP_R,
    unemployment_gap: GAP_U,
    units: { lag: "periods after the shock starts", output_gap: "log points" },
    summary: {
      output_gap: series(1, -1),
      inflation_gap: series(2, -0.5, { half_life: null, half_life_reason: "horizon ends first" }),
      rate_gap: series(0, 0.25, { cumulative: 0.4375 }),
      unemployment_gap: series(1, 0.5, { steady_state: 0.125 }),
      asymptotic_half_life: 2.5,
      sacrifice_ratio: 2,
      sacrifice_ratio_peak_lag: 0,
      sacrifice_ratio_trough_lag: 2,
      sacrifice_ratio_reason: null,
    },
    sacrifice_ratio_note: "Sacrifice ratio note text.",
    checks: CHECKS,
    equations: [{ id: "E1", text: "x_t = -a·r̃_{t-1} + d_t", meaning: "IS curve." }],
    assumptions: [],
    illustrative_note: "Illustrative model output, not a forecast.",
    method_note: "",
    ...over,
  } as unknown as ImpulseResponse;
}

/** GET .../library answers `library`; POST .../simulate answers `post` (a body, or a status+body). */
function mockApi(post: unknown, library: unknown = LIBRARY, postStatus = 200) {
  const fn = vi.fn((url: string, init?: RequestInit) => {
    const isPost = init?.method === "POST";
    const body = isPost ? post : library;
    const status = isPost ? postStatus : 200;
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
const posts = (fn: ReturnType<typeof mockApi>) =>
  fn.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");

afterEach(() => vi.unstubAllGlobals());

/** Render and wait until the library has filled the preset picker. */
async function open() {
  render(<Nk3ImpulsePanel parameters={PARAMS} />);
  await screen.findByRole("option", { name: "demand one_off name" });
  return screen.getByLabelText("Shock preset") as HTMLSelectElement;
}
const pick = (id: string) => userEvent.selectOptions(screen.getByLabelText("Shock preset"), id);
const run = () => userEvent.click(screen.getByRole("button", { name: "Run impulse responses" }));

describe("Nk3ImpulsePanel: the preset picker", () => {
  it("is a region 'Impulse responses' and reads the library from the API on mount", async () => {
    const fn = mockApi(response());
    await open();
    expect(screen.getByRole("region", { name: "Impulse responses" })).toBeInTheDocument();
    const [url, init] = fn.mock.calls[0]!;
    expect(url).toBe("/api/v1/economy/nk3/impulse-responses/library");
    expect(init?.method ?? "GET").toBe("GET");
  });

  it("lists the 11 library ids grouped by kind, selects demand.one_off, and has no cost_push.permanent", async () => {
    mockApi(response());
    const select = await open();
    const groups = [...select.querySelectorAll("optgroup")];
    expect(groups.map((g) => g.label)).toEqual(["Demand", "Fiscal", "Monetary", "Cost-push"]);
    const ids = groups.map((g) => [...g.querySelectorAll("option")].map((o) => o.value));
    expect(ids).toEqual([
      ["demand.one_off", "demand.persistent", "demand.permanent"],
      ["fiscal.one_off", "fiscal.persistent", "fiscal.permanent"],
      ["monetary.one_off", "monetary.persistent", "monetary.permanent"],
      ["cost_push.one_off", "cost_push.persistent"],
    ]);
    expect(select.querySelectorAll("option")).toHaveLength(11);
    expect(select.value).toBe("demand.one_off");
    expect(screen.queryByRole("option", { name: /cost_push permanent/ })).toBeNull();
  });

  it("shows exactly the entries the library sends (nothing is hard-coded)", async () => {
    const two = [LIBRARY[6]!, LIBRARY[0]!]; // monetary.one_off, demand.one_off
    mockApi(response(), two);
    render(<Nk3ImpulsePanel parameters={PARAMS} />);
    await screen.findByRole("option", { name: "monetary one_off name" });
    const select = screen.getByLabelText("Shock preset") as HTMLSelectElement;
    expect([...select.querySelectorAll("option")].map((o) => o.value)).toEqual([
      "monetary.one_off",
      "demand.one_off",
    ]);
    expect(select.value).toBe("demand.one_off");
  });
});

describe("Nk3ImpulsePanel: persistence and the request", () => {
  it("shows persistence only for persistent presets, default 0.5", async () => {
    mockApi(response());
    await open();
    expect(screen.queryByLabelText(/^Persistence/)).toBeNull();
    await pick("demand.persistent");
    expect(screen.getByLabelText(/^Persistence/)).toHaveValue("0.5");
    await pick("demand.permanent");
    expect(screen.queryByLabelText(/^Persistence/)).toBeNull();
    await pick("cost_push.persistent");
    expect(screen.getByLabelText(/^Persistence/)).toBeInTheDocument();
    await pick("cost_push.one_off");
    expect(screen.queryByLabelText(/^Persistence/)).toBeNull();
  });

  it("POSTs the form's parameters, the preset and the horizon; no persistence for a one-off", async () => {
    const fn = mockApi(response());
    await open();
    await pick("monetary.one_off");
    await run();
    await screen.findByTestId("sacrifice-ratio");
    const [url, init] = posts(fn)[0]!;
    expect(url).toBe("/api/v1/economy/nk3/impulse-responses/simulate");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.parameters).toEqual(PARAMS);
    expect(body.preset).toBe("monetary.one_off");
    expect(body.horizon).toBe(40);
    expect(body.persistence ?? null).toBeNull();
  });

  it("sends the typed persistence and horizon for a persistent preset", async () => {
    const fn = mockApi(response());
    await open();
    await pick("demand.persistent");
    await userEvent.clear(screen.getByLabelText(/^Persistence/));
    await userEvent.type(screen.getByLabelText(/^Persistence/), "0.7");
    await userEvent.clear(screen.getByLabelText(/^Horizon/));
    await userEvent.type(screen.getByLabelText(/^Horizon/), "25");
    await run();
    await screen.findByTestId("sacrifice-ratio");
    const body = JSON.parse((posts(fn)[0]![1] as RequestInit).body as string);
    expect(body.preset).toBe("demand.persistent");
    expect(body.persistence).toBe(0.7);
    expect(body.horizon).toBe(25);
  });

  it.each([
    ["demand.persistent", "0.96", /^Persistence/], // above the 0.95 cap (plan D2)
    ["cost_push.persistent", "0.95", /^Persistence/], // above the 0.9 cost-push cap (3.3 D3)
    ["demand.persistent", "-0.1", /^Persistence/],
    ["demand.one_off", "1", /^Horizon/], // below 2
    ["demand.one_off", "401", /^Horizon/], // above 400
    ["demand.one_off", "10.5", /^Horizon/], // not whole
  ])("%s with %s is refused client-side and nothing is sent", async (preset, typed, label) => {
    const fn = mockApi(response());
    await open();
    await pick(preset);
    await userEvent.clear(screen.getByLabelText(label));
    await userEvent.type(screen.getByLabelText(label), typed);
    await run();
    expect(screen.getByLabelText(label)).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
  });

  it("accepts the caps themselves (0.95 for demand, 0.9 for cost-push, horizons 2 and 400)", async () => {
    const fn = mockApi(response());
    await open();
    await pick("demand.persistent");
    await userEvent.clear(screen.getByLabelText(/^Persistence/));
    await userEvent.type(screen.getByLabelText(/^Persistence/), "0.95");
    await userEvent.clear(screen.getByLabelText(/^Horizon/));
    await userEvent.type(screen.getByLabelText(/^Horizon/), "400");
    await run();
    await screen.findByTestId("sacrifice-ratio");
    expect(posts(fn)).toHaveLength(1);
    await pick("cost_push.persistent");
    await userEvent.clear(screen.getByLabelText(/^Persistence/));
    await userEvent.type(screen.getByLabelText(/^Persistence/), "0.9");
    await userEvent.clear(screen.getByLabelText(/^Horizon/));
    await userEvent.type(screen.getByLabelText(/^Horizon/), "2");
    await run();
    expect(posts(fn)).toHaveLength(2);
  });

  it("shows the server's 422 text as an alert and draws nothing", async () => {
    mockApi(
      { detail: "persistence: persistence is not allowed for a one-off preset" },
      LIBRARY,
      422,
    );
    await open();
    await run();
    expect(await screen.findByRole("alert")).toHaveTextContent("not allowed for a one-off preset");
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });

  it("draws no chart before a run", async () => {
    mockApi(response());
    await open();
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.queryByTestId("sacrifice-ratio")).toBeNull();
  });
});

describe("Nk3ImpulsePanel: results", () => {
  async function ran(over: Record<string, unknown> = {}, preset = "monetary.one_off") {
    mockApi(response(over));
    await open();
    await pick(preset);
    await run();
    await screen.findByTestId("sacrifice-ratio");
  }

  it("draws four charts, each with the zero line 'Without the shock' and the series against the lags", async () => {
    await ran();
    const charts: [string, string, number[]][] = [
      ["Output gap response x", "With the shock", GAP_X],
      ["Inflation gap response π̃", "With the shock", GAP_PI],
      ["Real-rate gap response r̃", "With the shock", GAP_R],
      ["Unemployment gap response ũ", "With the shock", GAP_U],
    ];
    for (const [title, name, y] of charts) {
      const t = traces(title);
      const base = t.find((s) => s.name === "Without the shock")!;
      expect(base.x).toEqual(LAGS);
      expect(base.y).toEqual([0, 0, 0]);
      const s = t.find((tr) => tr.name === name)!;
      expect(s.x).toEqual(LAGS);
      expect(s.y).toEqual(y);
    }
  });

  it("shows the metrics table: peak, half-life, cumulative and long-run per series, 6 significant figures", async () => {
    await ran();
    const table = screen.getByRole("table", { name: "Impulse response metrics" });
    const heads = within(table)
      .getAllByRole("columnheader")
      .map((h) => h.textContent ?? "");
    const order = ["Peak lag", "Peak value", "Half-life", "Cumulative", "Long-run"];
    const at = order.map((o) => heads.findIndex((h) => h.includes(o)));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((p, q) => p - q)).toEqual(at);
    const cell = (s: string, f: string) => screen.getByTestId(`metric-${s}-${f}`).textContent;
    expect(cell("output_gap", "peak_lag")).toBe("1");
    expect(cell("output_gap", "peak_value")).toBe("-1");
    expect(cell("output_gap", "half_life")).toBe("1");
    expect(cell("output_gap", "cumulative")).toBe("-1.5");
    expect(cell("output_gap", "steady_state")).toBe("0");
    expect(cell("rate_gap", "peak_value")).toBe("0.25");
    expect(cell("rate_gap", "cumulative")).toBe("0.4375");
    expect(cell("unemployment_gap", "steady_state")).toBe("0.125");
    // A null half-life shows a dash and its reason.
    expect(cell("inflation_gap", "half_life")).toBe("—");
    expect(table).toHaveTextContent("horizon ends first");
  });

  it("labels what is measured within the horizon apart from the asymptotic half-life", async () => {
    await ran();
    const region = screen.getByRole("region", { name: "Impulse responses" });
    expect(region).toHaveTextContent(/measured within the horizon/i);
    const asym = screen.getByTestId("asymptotic-half-life");
    expect(asym).toHaveTextContent("2.5");
    expect(asym.parentElement).toHaveTextContent(/asymptotic/i);
  });

  it("an asymptotic half-life of null shows a dash", async () => {
    const s = response().summary;
    await ran({ summary: { ...s, asymptotic_half_life: null } });
    expect(screen.getByTestId("asymptotic-half-life")).toHaveTextContent("—");
  });

  it("puts the illustrative note before the metrics, and says a shock of size A gives A times", async () => {
    await ran();
    const note = screen.getByTestId("illustrative-note");
    const table = screen.getByRole("table", { name: "Impulse response metrics" });
    expect(note).toHaveTextContent("Illustrative model output");
    expect(note.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("region", { name: "Impulse responses" })).toHaveTextContent(
      /a shock of size A gives A times these responses/i,
    );
  });

  it("states SR = 1/κ as proved for a defined sacrifice ratio", async () => {
    await ran(); // kappa = 0.5 in the response, so 1/kappa = 2
    const line = screen.getByTestId("sacrifice-ratio");
    expect(typed(line)).toContain("1/κ = 2");
    expect(line).toHaveTextContent("proved for this preset");
    expect(screen.getByTestId("sacrifice-ratio-value")).toHaveTextContent("2");
    expect(screen.getByRole("region", { name: "Impulse responses" })).toHaveTextContent(
      "Sacrifice ratio note text.",
    );
  });

  it("takes 1/κ from the response's κ, not a fixed number", async () => {
    // kappa 0.25 -> 1/kappa = 4; SR 4 is the matching measured value (hand-chosen display data).
    const s = response().summary;
    await ran({
      parameters: { ...PARAMS, kappa: 0.25 },
      summary: { ...s, sacrifice_ratio: 4 },
    });
    expect(typed(screen.getByTestId("sacrifice-ratio"))).toContain("1/κ = 4");
  });

  it("explains a null sacrifice ratio by its reason and does not call it proved", async () => {
    const s = response().summary;
    await ran(
      {
        summary: {
          ...s,
          sacrifice_ratio: null,
          sacrifice_ratio_peak_lag: null,
          sacrifice_ratio_trough_lag: null,
          sacrifice_ratio_reason: "inflation never falls after its peak within the horizon",
        },
      },
      "demand.permanent",
    );
    const line = screen.getByTestId("sacrifice-ratio");
    expect(line).toHaveTextContent("inflation never falls after its peak within the horizon");
    expect(line).not.toHaveTextContent(/proved/i);
    expect(screen.getByTestId("sacrifice-ratio-value")).toHaveTextContent("—");
  });

  it("never claims 1/κ for persistent cost-push (the s-term changes the identity)", async () => {
    const s = response().summary;
    await ran(
      {
        preset: "cost_push.persistent",
        shock: { kind: "cost_push", profile: { size: 1, start_period: 1, persistence: 0.5 } },
        summary: { ...s, sacrifice_ratio: 2.25 },
      },
      "cost_push.persistent",
    );
    const line = screen.getByTestId("sacrifice-ratio");
    expect(line).not.toHaveTextContent("1/κ =");
    expect(line).not.toHaveTextContent(/proved/i);
    expect(screen.getByTestId("sacrifice-ratio-value")).toHaveTextContent("2.25");
  });

  it("says fiscal shares demand's channel while a fiscal preset is selected, and only then", async () => {
    mockApi(response());
    await open();
    expect(screen.queryByText(/same channel as demand in this model/i)).toBeNull();
    await pick("fiscal.one_off");
    expect(screen.getByText(/same channel as demand in this model/i)).toBeInTheDocument();
    await pick("monetary.one_off");
    expect(screen.queryByText(/same channel as demand in this model/i)).toBeNull();
  });

  it("shows the run's checks, its equations and a CSV button", async () => {
    await ran();
    expect(screen.getByTestId("check-is_residual")).toHaveTextContent("Pass");
    expect(screen.getByTestId("equation-E1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download impulse responses (CSV)" }),
    ).toBeInTheDocument();
  });
});

describe("Nk3ImpulsePanel: results for earlier inputs are marked, never hidden", () => {
  it("shows no note after a run, one after the preset, horizon or NK parameters change", async () => {
    mockApi(response());
    const { rerender } = render(<Nk3ImpulsePanel parameters={PARAMS} />);
    await screen.findByRole("option", { name: "demand one_off name" });
    await pick("monetary.one_off");
    await run();
    await screen.findByTestId("sacrifice-ratio");
    expect(screen.queryByTestId("irf-stale")).toBeNull();

    await pick("demand.one_off");
    expect(screen.getByTestId("irf-stale")).toBeTruthy();
    await pick("monetary.one_off");
    expect(screen.queryByTestId("irf-stale")).toBeNull();

    await userEvent.clear(screen.getByLabelText(/^Horizon/));
    await userEvent.type(screen.getByLabelText(/^Horizon/), "41");
    expect(screen.getByTestId("irf-stale")).toBeTruthy();
    await userEvent.clear(screen.getByLabelText(/^Horizon/));
    await userEvent.type(screen.getByLabelText(/^Horizon/), "40");
    expect(screen.queryByTestId("irf-stale")).toBeNull();

    rerender(<Nk3ImpulsePanel parameters={{ ...PARAMS, kappa: 0.25 }} />);
    expect(screen.getByTestId("irf-stale")).toBeTruthy();
    // The old result stays on screen with the note.
    expect(screen.getByTestId("sacrifice-ratio")).toBeTruthy();
  });
});
