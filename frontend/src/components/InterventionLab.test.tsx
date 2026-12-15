import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { InterventionResponse } from "@/lib/api/client";
import { interventionTables } from "@/lib/export/tables";
import { InterventionLab } from "./InterventionLab";
import { interventionSentence } from "./InterventionResults";
import { STALE_INPUTS_NOTE } from "./Workspace";

// Plotly needs a real browser; the E2E test draws the chart.
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A hand-made response (a shape fixture), worked by hand: Qd = 1000 - 50P, Qs = -200 + 100P,
// so P* = 1200/150 = 8 and Q* = 600; supply starts at P = 2. A tax of 3 on sellers:
// Pc = 8 + 3·100/150 = 10, Pp = 7, Q = 1000 - 500 = 500. CS = (20 - 10)·500/2 = 2500,
// PS = (7 - 2)·500/2 = 1250, revenue 3·500 = 1500, DWL = 3·100/2 = 150 (free welfare 5400).
// Buyers' share (10 - 8)/3 = 2/3. None of it comes from the code.
const META = {
  run_id: "intervention-run-1",
  created_at: "2026-01-01T00:00:00Z",
  input_hash: "e".repeat(64),
  simforge_version: "0.1.0",
  python_version: "3.12",
  numpy_version: "2",
  scipy_version: "1",
  platform: "test",
  elapsed_ms: 1,
  experiment_saved: true,
};
const state = (pc: number, pp: number, q: number, cs: number, ps: number, gov: number) => ({
  consumer_price: pc,
  producer_price: pp,
  quantity_demanded: q,
  quantity_supplied: q,
  quantity_traded: q,
  excess_demand: 0,
  consumer_expenditure: pc * q,
  producer_revenue: pp * q,
  government_balance: gov,
  consumer_surplus: cs,
  producer_surplus: ps,
  total_welfare: cs + ps + gov,
  deadweight_loss: 5400 - (cs + ps + gov),
});
const PARAMS = {
  demand_intercept: 1000,
  demand_slope: 50,
  supply_intercept: -200,
  supply_slope: 100,
  intervention: { kind: "tax", per_unit: 3, levied_on: "sellers" },
};
const SAMPLE = {
  model: {
    id: "economy.foundations.intervention",
    version: "1.0.0",
    name: "Intervention",
    description: "",
  },
  parameters: PARAMS,
  units: { quantity: "units", price: "$" },
  assumptions: [{ id: "linear_curves", statement: "Demand and supply are straight lines." }],
  equations: [{ id: "tax", text: "Pc = P* + t·d/(b + d)", meaning: "Buyers' price." }],
  before: state(8, 8, 600, 3600, 1800, 0),
  after: state(10, 7, 500, 2500, 1250, 1500),
  binding: true,
  allocation: "under",
  incidence: {
    consumer_share: 2 / 3,
    producer_share: 1 / 3,
    ped_point: -2 / 3,
    pes_point: 4 / 3,
    elasticity_form: 2 / 3,
  },
  floor_loss: null,
  diagram: {
    quantity: [0, 1000],
    demand_price: [20, 0],
    supply_price: [2, 12],
    shifted_price: [5, 15],
  },
  summary: {
    kind: "tax",
    binding: true,
    consumer_price: 10,
    producer_price: 7,
    quantity_traded: 500,
    excess_demand: 0,
    consumer_surplus: 2500,
    producer_surplus: 1250,
    government_balance: 1500,
    deadweight_loss: 150,
    consumer_share: 2 / 3,
  },
  checks: [
    {
      id: "welfare",
      label: "C1 welfare adds up",
      value: 0,
      threshold: 1e-12,
      passed: true,
      kind: "exact_identity",
      note: "note",
    },
  ],
  method_note: "Exact formulas.",
  illustrative_note: "Illustrative model output.",
  metadata: META,
} as unknown as InterventionResponse;

function mockApi(sim: unknown = SAMPLE, status = 200) {
  const json = (body: unknown, s = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status: s,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string, init?: RequestInit) =>
    String(url).endsWith("/intervention/simulate") && init?.method === "POST"
      ? json(sim, status)
      : json({ detail: `unexpected ${url}` }, 500),
  );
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

describe("InterventionLab", () => {
  it("starts with the contract's defaults: a tax of 3 on sellers", () => {
    mockApi();
    render(<InterventionLab />);
    expect(field(/^Demand intercept a/)).toHaveValue("1000");
    expect(field(/^Policy/)).toHaveValue("tax");
    expect(field(/^Tax per unit t/)).toHaveValue("3");
    expect(field(/^Paid to or by/)).toHaveValue("sellers");
  });

  it("sends the request and shows the table, the incidence and the sentence", async () => {
    const fetchMock = mockApi();
    render(<InterventionLab />);
    await run();
    const body = JSON.parse(posts(fetchMock)[0]![1]!.body as string);
    expect(body).toEqual(PARAMS);
    const results = within(screen.getByRole("region", { name: "Results" }));
    expect(results.getByTestId("after-consumer_price")).toHaveTextContent("10");
    expect(results.getByTestId("after-deadweight_loss")).toHaveTextContent("150");
    expect(results.getByTestId("binding")).toHaveTextContent("binds");
    expect(screen.getByTestId("intervention-sentence")).toHaveTextContent(
      "Buyers pay $2 more per unit and sellers keep $1 less, so buyers bear about 67% of the tax. " +
        "Quantity falls from 600 to 500 units, and $150 of welfare is lost.",
    );
  });

  it("switches to a floor: no side choice, the floor's amount is sent", async () => {
    const fetchMock = mockApi();
    render(<InterventionLab />);
    await userEvent.selectOptions(field(/^Policy/), "price_floor");
    expect(screen.queryByLabelText(/^Paid to or by/)).toBeNull();
    expect(field(/^Minimum price/)).toHaveValue("10");
    await run();
    const body = JSON.parse(posts(fetchMock)[0]![1]!.body as string);
    expect(body.intervention).toEqual({ kind: "price_floor", price: 10 });
  });

  it("blocks a zero tax without calling the server", async () => {
    const fetchMock = mockApi();
    render(<InterventionLab />);
    await userEvent.clear(field(/^Tax per unit t/));
    await userEvent.type(field(/^Tax per unit t/), "0");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("shows the server's refusal", async () => {
    mockApi({ detail: "the tax is so large that trade stops" }, 422);
    render(<InterventionLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("trade stops");
  });

  it("flags stale inputs", async () => {
    mockApi();
    render(<InterventionLab />);
    await run();
    await userEvent.selectOptions(field(/^Paid to or by/), "buyers");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });
});

describe("interventionSentence and CSV tables", () => {
  it("says a control that does not bind changes nothing", () => {
    const r = {
      ...SAMPLE,
      binding: false,
      summary: { ...SAMPLE.summary, kind: "price_ceiling" },
    } as InterventionResponse;
    expect(interventionSentence(r)).toBe(
      "This maximum price does not bind: the free-market price $8 already satisfies it, so " +
        "nothing changes.",
    );
  });

  it("exports the curves and the before-after table", () => {
    const [curves, states] = interventionTables(SAMPLE);
    expect(curves!.columns.map((c) => c.name)).toEqual([
      "quantity",
      "demand_price",
      "supply_price",
      "shifted_price",
    ]);
    expect(states!.columns[0]!.values).toContain("deadweight_loss");
    const row = states!.columns[0]!.values.indexOf("deadweight_loss");
    expect(states!.columns[2]!.values[row]).toBe(150);
  });
});
