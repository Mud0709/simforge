import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { InequalityResponse } from "@/lib/api/client";
import { InequalityLab } from "./InequalityLab";
import { STALE_INPUTS_NOTE } from "./Workspace";

// Plotly needs a real browser; the E2E test draws the chart.
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A hand-made response (a shape fixture), worked by hand: shares 0, 25, 75 (sum 100), t = 0.2,
// s = 1. Y = 0, 0, 0.25, 1: G = 1 − (0 + 0.25 + 1.25)/3 = 0.5. Revenue 20, T = 20/3 ≈ 6.667;
// after: 6.667, 26.667, 66.667 (sum 100), so G' = 0.5 × 0.8 = 0.4. Middle group net rate
// (5 − 6.667)/25 = −0.0667. The poorest group has no income: its rates are undefined.
const META = {
  run_id: "inequality-run-1",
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
const T = 20 / 3;
const row = (rank: number, y: number, after: number, net: number | null) => ({
  rank,
  income_before: y,
  income_after: after,
  share_before: y / 100,
  share_after: after / 100,
  tax_paid: 0.2 * y,
  transfer_received: T,
  average_tax_rate: y > 0 ? 0.2 : null,
  net_rate: net,
  marginal_tax_rate: 0.2,
});
const SAMPLE = {
  model: {
    id: "economy.foundations.inequality",
    version: "1.0.0",
    name: "Inequality",
    description: "",
  },
  parameters: { income_shares: [75, 0, 25], tax_rate: 0.2, transfer_share: 1 },
  units: { income: "currency units", share: "fraction", rate: "fraction" },
  assumptions: [{ id: "equal_groups", statement: "Every group holds the same number." }],
  equations: [{ id: "gini", text: "G = A/(A + B)", meaning: "Gini." }],
  groups: [row(1, 0, T, null), row(2, 25, 20 + T, (5 - T) / 25), row(3, 75, 60 + T, (15 - T) / 75)],
  lorenz: {
    population: [0, 1 / 3, 2 / 3, 1],
    income_before: [0, 0, 0.25, 1],
    income_after: [0, T / 100, (20 + 2 * T) / 100, 1],
  },
  gini_before: 0.5,
  gini_after: 0.4,
  gini_after_closed_form: 0.4,
  area_a_before: 0.25,
  area_b_before: 0.25,
  max_gini: 2 / 3,
  tax_revenue: 20,
  transfer_per_group: T,
  sorted_note: "The groups were sorted from poorest to richest.",
  rate_note: "A group with no income has no average or net tax rate.",
  shares_change: true,
  policy_note: "The tax is proportional; together they are progressive in net terms.",
  summary: {
    n_groups: 3,
    gini_before: 0.5,
    gini_after: 0.4,
    gini_change: -0.1,
    bottom_share_before: 0,
    top_share_before: 0.75,
    bottom_net_rate: null,
    transfer_per_group: T,
    tax_revenue: 20,
  },
  checks: [
    {
      id: "gini_mean_difference",
      label: "C1 trapezium Gini = mean-difference Gini",
      value: 0,
      threshold: 1e-14,
      passed: true,
      kind: "exact_identity",
      note: "note",
    },
  ],
  method_note: "Exact formulas.",
  illustrative_note: "Illustrative model output.",
  metadata: META,
} as unknown as InequalityResponse;

const PRESETS = [
  { id: "equal_shares", note: "Every group has 20 %.", request: { income_shares: [20, 20] } },
];

function mockApi(sim: unknown = SAMPLE, status = 200) {
  const json = (body: unknown, s = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status: s,
        headers: { "Content-Type": "application/json" },
      }),
    );
  const fetchMock = vi.fn((url: string, init?: RequestInit) =>
    String(url).endsWith("/inequality/simulate") && init?.method === "POST"
      ? json(sim, status)
      : String(url).endsWith("/inequality/presets")
        ? json(PRESETS)
        : json({ detail: `unexpected ${url}` }, 500),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const shares = () => screen.getByLabelText(/^Group incomes/);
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

describe("InequalityLab", () => {
  it("starts with the contract's defaults (InequalityInputs in schemas.py)", () => {
    mockApi();
    render(<InequalityLab />);
    expect(shares()).toHaveValue("6, 11, 16, 22, 45");
    expect(screen.getByLabelText(/^Tax rate t/)).toHaveValue("0.2");
    expect(screen.getByLabelText(/^Share of revenue returned s/)).toHaveValue("1");
  });

  it("blocks a single group or a word without calling the server", async () => {
    const fetchMock = mockApi();
    render(<InequalityLab />);
    await userEvent.clear(shares());
    await userEvent.type(shares(), "100");
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.getByText(/between 2 and 20 group incomes/)).toBeInTheDocument();
    await userEvent.clear(shares());
    await userEvent.type(shares(), "10, ten");
    expect(screen.getByText(/"ten" is not a number/)).toBeInTheDocument();
    await userEvent.clear(shares());
    await userEvent.type(shares(), "0 0");
    expect(screen.getByText(/needs a positive income/)).toBeInTheDocument();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it("sends the shares as numbers and shows the Gini and undefined rates", async () => {
    const fetchMock = mockApi();
    render(<InequalityLab />);
    await userEvent.clear(shares());
    await userEvent.type(shares(), "75; 0  25");
    await run();
    const body = JSON.parse(posts(fetchMock)[0]![1]!.body as string);
    expect(body).toEqual({ income_shares: [75, 0, 25], tax_rate: 0.2, transfer_share: 1 });
    const results = within(screen.getByRole("region", { name: "Results" }));
    expect(results.getByTestId("gini-before")).toHaveTextContent("0.5");
    expect(results.getByTestId("gini-after")).toHaveTextContent("0.4");
    expect(results.getByTestId("net-rate-1")).toHaveTextContent("undefined");
    expect(results.getByTestId("net-rate-2")).toHaveTextContent("-6.67 %");
    expect(results.getByText(/sorted from poorest to richest/)).toBeInTheDocument();
    expect(results.getByText(/the net rate rises with income/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Lorenz curve" })).toBeInTheDocument();
  });

  it("draws one curve and makes no progressivity claim when the shares do not change", async () => {
    mockApi({
      ...SAMPLE,
      gini_after: 0.5000000000000001,
      shares_change: false,
      transfer_per_group: 0,
    });
    render(<InequalityLab />);
    await run();
    const vis = within(screen.getByRole("region", { name: "Visualisation" }));
    expect(vis.getByText(/only one curve is drawn/)).toBeInTheDocument();
    const results = within(screen.getByRole("region", { name: "Results" }));
    expect(results.queryByText(/the net rate rises with income/)).toBeNull();
  });

  it("loads a preset and shows its note", async () => {
    mockApi();
    render(<InequalityLab />);
    await userEvent.click(await screen.findByRole("button", { name: "equal shares" }));
    expect(shares()).toHaveValue("20, 20");
    expect(screen.getByText("Every group has 20 %.")).toBeInTheDocument();
  });

  it("shows the server's refusal", async () => {
    mockApi({ detail: "income_shares[1] = 1e-10 is less than 1e-09 of the total" }, 422);
    render(<InequalityLab />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("less than 1e-09");
  });

  it("flags stale inputs", async () => {
    mockApi();
    render(<InequalityLab />);
    await run();
    await userEvent.type(screen.getByLabelText(/^Tax rate t/), "5");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });

  it("keeps its wide tables inside a box that scrolls sideways on a phone", async () => {
    mockApi();
    const { container } = render(<InequalityLab />);
    await run();
    const tables = [...container.querySelectorAll("table.data-table")];
    expect(tables.length).toBeGreaterThanOrEqual(2);
    for (const table of tables) expect(table.closest(".table-scroll")).not.toBeNull();
  });
});
