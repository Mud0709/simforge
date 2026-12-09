import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { MarketResponse } from "@/lib/api/client";
import { MarketLab } from "./MarketLab";
import { STALE_INPUTS_NOTE } from "./Workspace";

// Plotly needs a real browser; the E2E test draws the charts.
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A hand-made response (a shape fixture), worked by hand: Qd = 1000 - 50P, Qs = -200 + 100P,
// demand +300, examined at P = 6: Qd = 1000, Qs = 400, a shortage of 600 with 400 traded.
// PED from 6 to 6.6: Q 1000 -> 970, (-3%)/(10%) = -0.3. None of it comes from the code.
const META = {
  run_id: "market-run-1",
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
const state = (a: number, p: number, q: number) => ({
  demand_intercept: a,
  supply_intercept: -200,
  equilibrium_price: p,
  equilibrium_quantity: q,
  choke_price: a / 50,
  supply_start_price: 2,
  consumer_surplus: ((a / 50 - p) * q) / 2,
  producer_surplus: ((p - 2) * q) / 2,
  total_surplus: 0,
});
const SAMPLE = {
  model: { id: "economy.foundations.market", version: "1.0.0", name: "Market", description: "" },
  parameters: {
    demand_intercept: 1000,
    demand_slope: 50,
    supply_intercept: -200,
    supply_slope: 100,
    demand_shift: 300,
    supply_shift: 0,
    price_gap: -4,
    price_change_pct: 10,
    income: 2000,
    income_effect: 0.15,
    income_change_pct: 10,
  },
  units: { quantity: "units", price: "$", revenue: "$" },
  assumptions: [{ id: "linear_curves", statement: "Demand and supply are straight lines." }],
  equations: [{ id: "demand", text: "Qd = a − bP", meaning: "Demand." }],
  before: state(1000, 8, 600),
  after: state(1300, 10, 800),
  at_price: {
    price: 6,
    quantity_demanded: 1000,
    quantity_supplied: 400,
    excess_demand: 600,
    quantity_traded: 400,
    situation: "shortage",
  },
  demand_elasticity: {
    price_before: 6,
    price_after: 6.6,
    quantity_before: 1000,
    quantity_after: 970,
    ped_ib: -0.3,
    ped_ib_reverse: -0.34,
    ped_midpoint: -0.32,
    ped_point: -0.3,
    band: "inelastic",
    revenue_before: 6000,
    revenue_after: 6402,
    revenue_change: 402,
    unit_elastic_price: 13,
    max_revenue: 8450,
  },
  demand_elasticity_note: null,
  income_elasticity: null,
  income_elasticity_note: "YED is not defined here.",
  supply_elasticity: null,
  supply_elasticity_note: "PES is not defined here.",
  diagram: {
    price: [0, 30],
    demand_before: [1000, 0],
    supply_before: [0, 2800],
    demand_after: [1300, 0],
    supply_after: [0, 2800],
    revenue_after: [0, 0],
  },
  summary: {
    equilibrium_price_before: 8,
    equilibrium_quantity_before: 600,
    equilibrium_price_after: 10,
    equilibrium_quantity_after: 800,
    examined_price: 6,
    excess_demand: 600,
    consumer_surplus_after: 6400,
    producer_surplus_after: 3200,
    ped_ib: -0.3,
    revenue_change: 402,
    yed: null,
    pes_ib: null,
  },
  checks: [
    {
      id: "market_clears",
      label: "C1 Qd = Qs at the new equilibrium price",
      value: 0,
      threshold: 1e-12,
      passed: true,
      kind: "numerical_diagnostic",
      note: "note",
    },
  ],
  method_note: "Exact formulas.",
  illustrative_note: "Illustrative model output.",
  metadata: META,
} as unknown as MarketResponse;

function mockApi(sim: unknown = SAMPLE, status = 200) {
  const json = (body: unknown, s = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status: s,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string, init?: RequestInit) =>
    String(url).endsWith("/market/simulate") && init?.method === "POST"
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

describe("MarketLab", () => {
  it("starts with the contract's defaults (MarketInputs in schemas.py)", () => {
    mockApi();
    render(<MarketLab />);
    expect(field(/^Demand intercept a/)).toHaveValue("1000");
    expect(field(/^Demand slope b/)).toHaveValue("50");
    expect(field(/^Supply intercept c/)).toHaveValue("-200");
    expect(field(/^Shift demand by/)).toHaveValue("300");
    expect(field(/^Price change for PED/)).toHaveValue("10");
  });

  it("blocks a zero demand slope without calling the server", async () => {
    const fetchMock = mockApi();
    render(<MarketLab />);
    await userEvent.clear(field(/^Demand slope b/));
    await userEvent.type(field(/^Demand slope b/), "0");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.getByText("Must be ≥ 0.001")).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("sends every field as a number and shows the shortage and the elasticity", async () => {
    const fetchMock = mockApi();
    render(<MarketLab />);
    await userEvent.clear(field(/^Examine a price/));
    await userEvent.type(field(/^Examine a price/), "-4");
    await run();
    const body = JSON.parse(posts(fetchMock)[0]![1]!.body as string);
    expect(body).toEqual({ ...SAMPLE.parameters });
    const results = within(screen.getByRole("region", { name: "Results" }));
    expect(results.getByTestId("situation")).toHaveTextContent(
      "shortage of 600 units; 400 units are traded",
    );
    expect(results.getByRole("row", { name: /^PED, P 6 → 6.6/ })).toHaveTextContent("-0.3");
    expect(results.getByText("PES is not defined here.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Demand and supply" })).toBeInTheDocument();
  });

  it("shows the server's refusal", async () => {
    mockApi({ detail: "the market after the shifts has no equilibrium" }, 422);
    render(<MarketLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no equilibrium");
  });

  it("flags stale inputs", async () => {
    mockApi();
    render(<MarketLab />);
    await run();
    await userEvent.type(field(/^Income Y/), "0");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });
});
