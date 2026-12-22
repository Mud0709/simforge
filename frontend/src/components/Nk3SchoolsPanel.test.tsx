/**
 * Roadmap 3.5, slice 3: the "Schools of thought" panel on /economy/nk3
 * (docs/plans/ROADMAP_3_5_PLAN.md, D2-D6, D8; slice 3 acceptance). Mirrors Nk3ImpulsePanel.test.tsx.
 *
 * What is fixed here (the plan leaves the labels open; they are those of the shipped panel):
 * - `Nk3SchoolsPanel` takes one optional prop `initial` = {preset, persistence, horizon} as typed
 *   text (a reopened run), and is a `<section>` named by its h2 "Schools of thought".
 * - The framing note (plan D5) is in the panel from the start, before any run and before any
 *   chart, with the exact text of the plan; the page shows it again from the response.
 * - Controls: select "Shock for the three sets" (the impulse library, 11 presets), text input
 *   "Persistence ρ" ONLY for a persistent preset (default 0.5, [0, 0.95], [0, 0.9] for cost-push),
 *   text input whose label contains "horizon" (default 40, whole number in [2, 400]), button "Compare the three sets".
 * - Request: POST /api/v1/economy/nk3/schools/simulate with {preset, persistence, horizon};
 *   persistence is null for a preset that is not persistent. An invalid field is
 *   `aria-invalid="true"` after Run and nothing is sent.
 * - After a run: four charts (titles below), each with exactly three traces named by the set's
 *   `name`, in the response's (historical) order; `table aria-label="School sets"` (one row per
 *   set: name, a, κ, assumptions, policy views); `table aria-label="Metrics by set"` in the same
 *   order, not ranked, the sacrifice-ratio cell labelled "(proved)" (with 1/κ) unless the preset
 *   is cost_push.persistent, where it is labelled "(measured)" (plan D5; 3.4 D4).
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { SchoolsResponse } from "@/lib/api/client";
import { Nk3SchoolsPanel } from "./Nk3SchoolsPanel";

// Plotly needs a real browser; the mock keeps the traces it was handed (as JSON in an attribute).
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, data }: { title: string; data: unknown }) => (
    <div role="img" aria-label={title} data-traces={JSON.stringify(data)} />
  ),
}));

type Trace = {
  name?: string;
  x?: number[];
  y?: number[];
  line?: { color?: string; width?: number };
};
const traces = (title: string): Trace[] =>
  JSON.parse(screen.getByRole("img", { name: title }).getAttribute("data-traces")!) as Trace[];

// The framing note of plan D5, copied from the plan.
const FRAMING =
  "Schools of thought here are assumption sets: what follows if you assume this. Each is one " +
  "stylised parameter set inside a New Keynesian model, with the same policy rule; they say " +
  "nothing about which school is right.";

// The 11 presets of the impulse library (3.4 D2), written by hand.
const KINDS = ["demand", "fiscal", "monetary", "cost_push"] as const;
const PROFILES = ["one_off", "persistent", "permanent"] as const;
const PRESETS = KINDS.flatMap((kind) =>
  PROFILES.filter((p) => !(kind === "cost_push" && p === "permanent")).map(
    (profile) => `${kind}.${profile}`,
  ),
);
const LIBRARY = KINDS.flatMap((kind) =>
  PROFILES.filter((p) => !(kind === "cost_push" && p === "permanent")).map((profile) => ({
    id: `${kind}.${profile}`,
    kind,
    profile,
    name: `${kind} ${profile} name`,
    description: `${kind} ${profile} description`,
  })),
);

// A small hand-made response (display only, not computed by any model): horizon 3, lags 0..2.
// The set values a and kappa are those of plan D3; the sacrifice ratios are 1/kappa (plan D3).
const LAGS = [0, 1, 2];
const metrics = (peakLag: number, peakValue: number, over: object = {}) => ({
  steady_state: 0,
  peak_lag: peakLag,
  peak_value: peakValue,
  half_life: 1,
  half_life_reason: null,
  cumulative: 1.5,
  ...over,
});
const SETS = [
  { id: "keynesian", name: "Keynesian", a: 0.5, kappa: 0.2, sr: 5 },
  { id: "monetarist", name: "Monetarist", a: 1.5, kappa: 0.5, sr: 2 },
  { id: "new_classical", name: "New Classical", a: 1, kappa: 1.5, sr: 2 / 3 },
] as const;
const ASSUMES: Record<string, string[]> = {
  keynesian: ["sticky prices assumption text", "spending not rate-sensitive text"],
  monetarist: ["spending rate-sensitive text", "moderate price adjustment text"],
  new_classical: ["flexible prices text", "backward-looking expectations text"],
};
const VIEWS: Record<string, string> = {
  keynesian: "Keynesian policy views (not modelled here) text",
  monetarist: "Monetarist policy views (not modelled here) text",
  new_classical: "New Classical policy views (not modelled here) text",
};
// Distinct series per set, so a swapped or merged trace would show.
const X = [
  [1, -0.05, -0.0475],
  [1, -0.375, -0.1],
  [1, -0.75, 0.25],
];
const school = (s: (typeof SETS)[number], i: number, over: object = {}) => ({
  id: s.id,
  name: s.name,
  assumes: ASSUMES[s.id],
  policy_views: VIEWS[s.id],
  parameters: { a: s.a, kappa: s.kappa, phi_pi: 0.5, phi_x: 0, beta: 2 },
  output_gap: X[i],
  inflation_gap: X[i]!.map((v) => v + 10),
  rate_gap: X[i]!.map((v) => v + 20),
  unemployment_gap: X[i]!.map((v) => v + 30),
  summary: {
    output_gap: metrics(0, 1),
    inflation_gap: metrics(1, 0.25 + i),
    rate_gap: metrics(0, 0.5),
    unemployment_gap: metrics(0, -0.5),
    asymptotic_half_life: null,
    sacrifice_ratio: s.sr,
    sacrifice_ratio_peak_lag: 0,
    sacrifice_ratio_trough_lag: 2,
    sacrifice_ratio_reason: null,
  },
  sacrifice_ratio_note: "",
  checks: [
    {
      id: `is_residual_${s.id}`,
      label: `IS residual of ${s.name}`,
      value: 0,
      threshold: 1e-12,
      passed: true,
      kind: "exact_identity",
      note: "n",
    },
  ],
  ...over,
});

function response(over: Record<string, unknown> = {}): SchoolsResponse {
  return {
    model: { id: "economy.nk3.schools", version: "1.0.0", name: "Schools", description: "" },
    metadata: { run_id: "0123abcd-0000-0000-0000-000000000000" },
    preset: "monetary.one_off",
    persistence: null,
    shock: { kind: "monetary", profile: { size: 1, start_period: 1, persistence: 0 } },
    horizon: 3,
    lags: LAGS,
    schools: SETS.map((s, i) => school(s, i)),
    units: { lag: "periods after the shock starts", output_gap: "log points" },
    assumptions: [
      { id: "common_rule", statement: "common rule statement text" },
      { id: "shared_phillips_curve", statement: "shared Phillips curve statement text" },
      { id: "stylised_sets", statement: "stylised sets statement text" },
    ],
    equations: [],
    framing_note: FRAMING,
    method_note: "Method note text.",
    illustrative_note: "Illustrative model output, not a forecast.",
    ...over,
  } as unknown as SchoolsResponse;
}

/** GET answers `library`; POST answers `post` (a body, or a status+body). */
function mockApi(post: unknown, library: unknown = LIBRARY, postStatus = 200) {
  const fn = vi.fn((_url: string, init?: RequestInit) => {
    const isPost = init?.method === "POST";
    return Promise.resolve(
      new Response(JSON.stringify(isPost ? post : library), {
        status: isPost ? postStatus : 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
const posts = (fn: ReturnType<typeof mockApi>) =>
  fn.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
const body = (fn: ReturnType<typeof mockApi>) =>
  JSON.parse((posts(fn)[0]![1] as RequestInit).body as string);

afterEach(() => vi.unstubAllGlobals());

async function open(props: Parameters<typeof Nk3SchoolsPanel>[0] = {}) {
  render(<Nk3SchoolsPanel {...props} />);
  await screen.findByRole("option", { name: "demand one_off name" });
  return screen.getByLabelText("Shock for the three sets") as HTMLSelectElement;
}
const pick = (id: string) =>
  userEvent.selectOptions(screen.getByLabelText("Shock for the three sets"), id);
const run = () => userEvent.click(screen.getByRole("button", { name: "Compare the three sets" }));
const sets = () => screen.findByRole("table", { name: "School sets" });
const rowOf = (table: HTMLElement, name: string) =>
  within(table).getByRole("rowheader", { name }).closest("tr")!;

describe("Nk3SchoolsPanel: the framing note (plan D5)", () => {
  it("is a region 'Schools of thought' that shows the framing note before any run", () => {
    mockApi(response());
    render(<Nk3SchoolsPanel />);
    expect(screen.getByRole("region", { name: "Schools of thought" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Schools of thought" })).toBeInTheDocument();
    expect(screen.getByTestId("schools-framing")).toHaveTextContent(FRAMING);
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("comes before every chart and before the tables once a run has drawn them", async () => {
    mockApi(response());
    await open();
    await run();
    await sets();
    const note = screen.getByTestId("schools-framing");
    const firstChart = screen.getAllByRole("img")[0]!;
    const firstTable = screen.getAllByRole("table")[0]!;
    const before = (a: Node, b: Node) =>
      !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(note, firstChart)).toBe(true);
    expect(before(note, firstTable)).toBe(true);
    // The response repeats the note, also before the charts, and the illustrative note too.
    const again = screen.getByTestId("schools-framing-result");
    expect(again).toHaveTextContent(FRAMING);
    expect(before(again, firstChart)).toBe(true);
    expect(before(screen.getByTestId("illustrative-note"), firstChart)).toBe(true);
  });
});

describe("Nk3SchoolsPanel: the form and the request", () => {
  it("lists exactly the library's presets and starts on demand.one_off", async () => {
    const select = await (async () => {
      mockApi(response());
      return open();
    })();
    expect([...select.querySelectorAll("option")].map((o) => o.value).sort()).toEqual(
      [...PRESETS].sort(),
    );
    expect(select.value).toBe("demand.one_off");
  });

  it("shows persistence only for persistent presets, default 0.5, and the horizon default 40", async () => {
    mockApi(response());
    await open();
    expect(screen.queryByLabelText(/^Persistence/)).toBeNull();
    expect(screen.getByLabelText(/^(?!Slider).*horizon/i)).toHaveValue("40");
    await pick("demand.persistent");
    expect(screen.getByLabelText(/^Persistence/)).toHaveValue("0.5");
    await pick("demand.permanent");
    expect(screen.queryByLabelText(/^Persistence/)).toBeNull();
    await pick("cost_push.persistent");
    expect(screen.getByLabelText(/^Persistence/)).toBeInTheDocument();
    await pick("cost_push.one_off");
    expect(screen.queryByLabelText(/^Persistence/)).toBeNull();
  });

  it("POSTs preset, horizon and persistence null for a preset that is not persistent", async () => {
    const fn = mockApi(response());
    await open();
    await pick("monetary.one_off");
    await run();
    await sets();
    expect(posts(fn)).toHaveLength(1);
    expect(posts(fn)[0]![0]).toBe("/api/v1/economy/nk3/schools/simulate");
    expect(body(fn)).toMatchObject({ preset: "monetary.one_off", persistence: null, horizon: 40 });
  });

  it("sends the typed persistence and horizon for a persistent preset", async () => {
    const fn = mockApi(response({ preset: "demand.persistent", persistence: 0.7 }));
    await open();
    await pick("demand.persistent");
    await userEvent.clear(screen.getByLabelText(/^Persistence/));
    await userEvent.type(screen.getByLabelText(/^Persistence/), "0.7");
    await userEvent.clear(screen.getByLabelText(/^(?!Slider).*horizon/i));
    await userEvent.type(screen.getByLabelText(/^(?!Slider).*horizon/i), "25");
    await run();
    await sets();
    expect(body(fn)).toMatchObject({ preset: "demand.persistent", persistence: 0.7, horizon: 25 });
  });

  it("ignores a persistence typed earlier once the preset is not persistent", async () => {
    const fn = mockApi(response());
    await open();
    await pick("demand.persistent");
    await userEvent.clear(screen.getByLabelText(/^Persistence/));
    await userEvent.type(screen.getByLabelText(/^Persistence/), "0.7");
    await pick("demand.permanent");
    await run();
    await sets();
    expect(body(fn)).toMatchObject({ preset: "demand.permanent", persistence: null });
  });

  it.each([
    ["demand.persistent", "0.96", /^Persistence/], // above the 0.95 cap (3.4 D2)
    ["cost_push.persistent", "0.95", /^Persistence/], // above the 0.9 cost-push cap (3.3 D3)
    ["demand.persistent", "-0.1", /^Persistence/],
    ["demand.persistent", "", /^Persistence/],
    ["demand.one_off", "1", /^(?!Slider).*horizon/i], // below 2
    ["demand.one_off", "401", /^(?!Slider).*horizon/i], // above 400
    ["demand.one_off", "10.5", /^(?!Slider).*horizon/i], // not whole
    ["demand.one_off", "abc", /^(?!Slider).*horizon/i],
  ])("%s with %s is refused client-side and nothing is sent", async (preset, typed, label) => {
    const fn = mockApi(response());
    await open();
    await pick(preset);
    await userEvent.clear(screen.getByLabelText(label));
    if (typed) await userEvent.type(screen.getByLabelText(label), typed);
    await run();
    expect(screen.getByLabelText(label)).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("accepts the caps themselves (0.95 demand, 0.9 cost-push, horizons 2 and 400)", async () => {
    const fn = mockApi(response());
    await open();
    await pick("demand.persistent");
    await userEvent.clear(screen.getByLabelText(/^Persistence/));
    await userEvent.type(screen.getByLabelText(/^Persistence/), "0.95");
    await userEvent.clear(screen.getByLabelText(/^(?!Slider).*horizon/i));
    await userEvent.type(screen.getByLabelText(/^(?!Slider).*horizon/i), "400");
    await run();
    await sets();
    expect(posts(fn)).toHaveLength(1);
    await pick("cost_push.persistent");
    await userEvent.clear(screen.getByLabelText(/^Persistence/));
    await userEvent.type(screen.getByLabelText(/^Persistence/), "0.9");
    await userEvent.clear(screen.getByLabelText(/^(?!Slider).*horizon/i));
    await userEvent.type(screen.getByLabelText(/^(?!Slider).*horizon/i), "2");
    await run();
    await vi.waitFor(() => expect(posts(fn)).toHaveLength(2));
    expect(JSON.parse((posts(fn)[1]![1] as RequestInit).body as string)).toMatchObject({
      preset: "cost_push.persistent",
      persistence: 0.9,
      horizon: 2,
    });
  });

  it("shows the server's 422 text as an alert", async () => {
    mockApi({ detail: "persistence 0.95 is above the cap" }, LIBRARY, 422);
    await open();
    await run();
    expect(await screen.findByRole("alert")).toHaveTextContent(/above the cap/);
    expect(screen.queryByRole("table", { name: "School sets" })).toBeNull();
  });
});

describe("Nk3SchoolsPanel: a reopened run", () => {
  it("fills the preset, persistence and horizon from `initial`, and a run sends them", async () => {
    const fn = mockApi(response({ preset: "monetary.persistent", persistence: 0.45, horizon: 23 }));
    const select = await open({
      initial: { preset: "monetary.persistent", persistence: "0.45", horizon: "23" },
    });
    expect(select.value).toBe("monetary.persistent");
    expect(screen.getByLabelText(/^Persistence/)).toHaveValue("0.45");
    expect(screen.getByLabelText(/^(?!Slider).*horizon/i)).toHaveValue("23");
    expect(posts(fn)).toHaveLength(0); // opening a run does not run it
    await run();
    await sets();
    expect(body(fn)).toMatchObject({
      preset: "monetary.persistent",
      persistence: 0.45,
      horizon: 23,
    });
  });

  it("shows no persistence field for a reopened one-off run, with its horizon", async () => {
    mockApi(response());
    const select = await open({
      initial: { preset: "fiscal.one_off", persistence: "", horizon: "17" },
    });
    expect(select.value).toBe("fiscal.one_off");
    expect(screen.queryByLabelText(/^Persistence/)).toBeNull();
    expect(screen.getByLabelText(/^(?!Slider).*horizon/i)).toHaveValue("17");
  });
});

describe("Nk3SchoolsPanel: the charts (three lines each, labelled by set)", () => {
  it("draws four charts, each with exactly the three sets' traces in historical order", async () => {
    mockApi(response());
    await open();
    await run();
    await sets();
    expect(screen.getAllByRole("img")).toHaveLength(4);
    const charts: [string, "output_gap" | "inflation_gap" | "rate_gap" | "unemployment_gap"][] = [
      ["Output gap x", "output_gap"],
      ["Inflation gap π̃", "inflation_gap"],
      ["Real-rate gap r̃", "rate_gap"],
      ["Unemployment gap ũ", "unemployment_gap"],
    ];
    const shift = { output_gap: 0, inflation_gap: 10, rate_gap: 20, unemployment_gap: 30 };
    for (const [title, key] of charts) {
      const t = traces(title);
      expect(t.map((s) => s.name)).toEqual(["Keynesian", "Monetarist", "New Classical"]);
      t.forEach((s, i) => {
        expect(s.x).toEqual(LAGS);
        expect(s.y).toEqual(X[i]!.map((v) => v + shift[key]));
      });
    }
  });

  it("treats the sets alike: distinct colours, equal line widths, no highlighted set", async () => {
    mockApi(response());
    await open();
    await run();
    await sets();
    const t = traces("Output gap x");
    expect(new Set(t.map((s) => s.line?.color)).size).toBe(3);
    expect(t.every((s) => s.line?.color)).toBe(true);
    expect(new Set(t.map((s) => s.line?.width)).size).toBe(1);
  });
});

describe("Nk3SchoolsPanel: the sets table (assumptions and policy views, plan D3, D6)", () => {
  it("has one row per set in historical order, with a, kappa, assumptions and policy views", async () => {
    mockApi(response());
    await open();
    await run();
    const table = await sets();
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(1 + 3); // header + three sets
    const bodyRows = rows.slice(1);
    expect(bodyRows.map((r) => within(r).getByRole("rowheader").textContent)).toEqual(
      SETS.map((s) => s.name),
    );
    SETS.forEach((s, i) => {
      const cells = within(bodyRows[i]!).getAllByRole("cell");
      expect(cells[0]).toHaveTextContent(String(s.a));
      expect(cells[1]).toHaveTextContent(String(s.kappa));
      for (const text of ASSUMES[s.id]!) expect(bodyRows[i]).toHaveTextContent(text);
      expect(bodyRows[i]).toHaveTextContent(VIEWS[s.id]!);
    });
    // The views are words, labelled as not modelled (plan D3).
    expect(
      within(table).getByRole("columnheader", { name: /policy views.*not modelled/i }),
    ).toBeVisible();
  });

  it("states the shared assumptions and the method note", async () => {
    mockApi(response());
    await open();
    await run();
    await sets();
    for (const t of [
      "common rule statement text",
      "shared Phillips curve statement text",
      "stylised sets statement text",
      "Method note text.",
    ])
      expect(screen.getByText(t)).toBeInTheDocument();
  });
});

describe("Nk3SchoolsPanel: the metrics table (labels, no ranking, plan D5)", () => {
  it("lists the sets in historical order, with the measured-within-the-horizon labels", async () => {
    mockApi(response());
    await open();
    await run();
    await sets();
    const table = screen.getByRole("table", { name: "Metrics by set" });
    const names = within(table)
      .getAllByRole("rowheader")
      .map((h) => h.textContent);
    expect(names).toEqual(["Keynesian", "Monetarist", "New Classical"]);
    // The sacrifice ratios fall in this order, 5, 2, 2/3, yet the rows do not follow the metric.
    expect(within(table).getByRole("columnheader", { name: /half-life.*measured/i })).toBeVisible();
    expect(
      within(table).getByRole("columnheader", { name: /cumulative.*measured/i }),
    ).toBeVisible();
    expect(screen.queryByText(/\b(best|winner|worst)\b/i)).toBeNull();
  });

  it("shows each set's peak (lag) and cumulative from its own summary", async () => {
    mockApi(response());
    await open();
    await run();
    await sets();
    const table = screen.getByRole("table", { name: "Metrics by set" });
    // inflation_gap peak value is 0.25 + i at lag 1, output gap peak 1 at lag 0, cumulative 1.5.
    SETS.forEach((s, i) => {
      const cells = within(rowOf(table, s.name)).getAllByRole("cell");
      expect(cells[0]).toHaveTextContent("1 (0)");
      expect(cells[1]).toHaveTextContent(`${0.25 + i} (1)`);
      expect(cells[3]).toHaveTextContent("1.5");
    });
  });

  it("shows a dash, not a number, for a half-life the horizon did not reach", async () => {
    const schools = SETS.map((s, i) =>
      school(s, i, {
        summary: {
          ...school(s, i).summary,
          inflation_gap: metrics(1, 0.25, { half_life: null, half_life_reason: "horizon ends" }),
        },
      }),
    );
    mockApi(response({ schools }));
    await open();
    await run();
    await sets();
    const table = screen.getByRole("table", { name: "Metrics by set" });
    expect(within(rowOf(table, "Keynesian")).getAllByRole("cell")[2]).toHaveTextContent("—");
  });

  it.each(PRESETS.filter((p) => p !== "cost_push.persistent"))(
    "%s: the sacrifice ratio is labelled (proved) with 1/κ from each set's own kappa",
    async (preset) => {
      mockApi(response({ preset }));
      await open();
      await pick(preset);
      await run();
      await sets();
      const table = screen.getByRole("table", { name: "Metrics by set" });
      // 1/kappa: 1/0.2 = 5, 1/0.5 = 2, 1/1.5 = 0.666667 (6 significant figures).
      const expected = [
        [/1\/κ = 5\b/, /^5 /],
        [/1\/κ = 2\b/, /^2 /],
        [/1\/κ = 0\.666667\b/, /^0\.666667 /],
      ] as const;
      SETS.forEach((s, i) => {
        const cell = within(rowOf(table, s.name)).getAllByRole("cell")[4]!;
        expect(cell).toHaveTextContent(/\(proved\)/);
        expect(cell).not.toHaveTextContent(/measured/);
        expect(cell).toHaveTextContent(expected[i]![0]);
        expect(cell.textContent).toMatch(expected[i]![1]);
      });
    },
  );

  it("cost_push.persistent: the sacrifice ratio is labelled (measured), never proved or 1/κ", async () => {
    const schools = SETS.map((s, i) =>
      school(s, i, {
        summary: { ...school(s, i).summary, sacrifice_ratio: 4.5 + i },
      }),
    );
    mockApi(response({ preset: "cost_push.persistent", persistence: 0.5, schools }));
    await open();
    await pick("cost_push.persistent");
    await run();
    await sets();
    const table = screen.getByRole("table", { name: "Metrics by set" });
    SETS.forEach((s, i) => {
      const cell = within(rowOf(table, s.name)).getAllByRole("cell")[4]!;
      expect(cell).toHaveTextContent(`${4.5 + i} (measured)`);
      expect(cell).not.toHaveTextContent(/proved|1\/κ/);
    });
  });

  it("an undefined sacrifice ratio shows a dash and its reason, and is not called proved", async () => {
    const schools = SETS.map((s, i) =>
      school(s, i, {
        summary: {
          ...school(s, i).summary,
          sacrifice_ratio: null,
          sacrifice_ratio_reason: "inflation never falls",
        },
      }),
    );
    mockApi(response({ preset: "demand.permanent", schools }));
    await open();
    await pick("demand.permanent");
    await run();
    await sets();
    const table = screen.getByRole("table", { name: "Metrics by set" });
    const cell = within(rowOf(table, "Monetarist")).getAllByRole("cell")[4]!;
    expect(cell).toHaveTextContent("—");
    expect(cell).toHaveTextContent("inflation never falls");
    expect(cell).not.toHaveTextContent(/proved/);
  });
});

describe("Nk3SchoolsPanel: checks and CSV", () => {
  it("lists each set's own checks under its name", async () => {
    mockApi(response());
    await open();
    await run();
    await sets();
    for (const s of SETS) {
      const details = screen.getByText(`Checks for the ${s.name} set`).closest("details")!;
      expect(within(details).getByTestId(`check-is_residual_${s.id}`)).toBeInTheDocument();
      expect(within(details).getAllByTestId(/^check-/)).toHaveLength(1);
    }
  });

  it("offers the CSV download of the three sets' paths", async () => {
    mockApi(response());
    await open();
    await run();
    await sets();
    expect(
      screen.getByRole("button", { name: "Download responses by school set (CSV)" }),
    ).toBeInTheDocument();
  });
});

describe("Nk3SchoolsPanel: results for earlier inputs are marked, never hidden", () => {
  it("shows no note after a run, and one after the preset or the horizon changes", async () => {
    mockApi(response());
    await open();
    await pick("monetary.one_off");
    await run();
    await sets();
    expect(screen.queryByTestId("schools-stale")).toBeNull();

    await pick("demand.one_off");
    expect(screen.getByTestId("schools-stale")).toBeTruthy();
    await pick("monetary.one_off");
    expect(screen.queryByTestId("schools-stale")).toBeNull();

    const horizon = screen.getByLabelText(/^(?!Slider).*horizon/i);
    await userEvent.clear(horizon);
    await userEvent.type(horizon, "12");
    expect(screen.getByTestId("schools-stale")).toBeTruthy();
    expect(await sets()).toBeTruthy(); // the old result stays, marked
  });
});
