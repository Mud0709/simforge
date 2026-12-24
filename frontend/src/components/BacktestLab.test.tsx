import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import type { BacktestResponse } from "@/lib/api/client";
import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { BacktestLab, breakEven, strategyFrom } from "./BacktestLab";

const charts: string[] = [];
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => {
    charts.push(title);
    return <div role="img" aria-label={title} />;
  },
}));

const DATASET: ChosenDataset = {
  label: "prices.csv",
  sha256: "f".repeat(64),
  source: { kind: "sample", sample_id: "momentum_prices" },
  options: { delimiter: "comma", missing_markers: ["NA"], column_types: [] },
  columns: ["date", "price"],
};

function Chosen() {
  const { setDataset } = useQuantData();
  useEffect(() => setDataset(DATASET), [setDataset]);
  return null;
}

type Metrics = BacktestResponse["strategy"];

/**
 * The backend's hand example P = 10, 11, 12, 11, 10, 11, 12 with momentum L = 1, long and
 * short, c = 1 %: equity ends at 1323/2000, so the total return is -33.85 %; every gross return
 * is negative, so no cost makes it break even. Buy-and-hold over the same span enters at
 * P_2 = 12 and ends at P_6 = 12, so it loses only its 1 % entry cost. (Too short for the server's 30-period minimum:
 * this response only checks what the page shows.)
 */
const STRATEGY: Metrics = {
  periods: 4,
  total_return: 1323 / 2000 - 1,
  annual_return: null,
  volatility: 0.1,
  sharpe: -2.5,
  max_drawdown: 0.3385,
  turnover: 0.75,
  exposure: 1,
  hit_rate: 0,
  trades: 3,
  break_even_bps: null,
  break_even_status: "loses_before_costs",
  label: "point_estimate",
};
const BENCHMARK: Metrics = {
  ...STRATEGY,
  total_return: 0.99 * (12 / 12) - 1, // (1 - c) P_6 / P_2: entry cost only
  sharpe: 0.5,
  trades: 1,
  break_even_bps: null,
  break_even_status: "above_range",
};

const RESULT: BacktestResponse = {
  model: { id: "quant.backtest.run", version: "1.0.0", name: "Backtest", description: "" },
  dataset: {
    source: "sample",
    sample_id: "momentum_prices",
    sha256: "ab",
    byte_size: 1,
    had_bom: false,
  },
  options: DATASET.options,
  recipe_sha256: "cd".repeat(32),
  recipe_steps: 0,
  n_rows: 7,
  column: { index: 1, name: "price" },
  time_column: { index: 0, name: "date" },
  settings: {
    strategy: { kind: "momentum", lookback: 20 },
    direction: "long_only",
    cost_bps: 10,
    periods_per_year: null,
  },
  resolved: {
    n: 7,
    first_signal: 1,
    periods: 4,
    periods_per_year: 252,
    periods_per_year_source: "dates",
    start: { period: 2, source_row: 3, date: "2024-01-03" },
    end: { period: 6, source_row: 7, date: "2024-01-09" },
  },
  strategy: STRATEGY,
  benchmark: BENCHMARK,
  ruined: null,
  plot: {
    k: 1,
    cap: 2000,
    thinned: false,
    positions: [2, 3, 4, 5, 6],
    source_rows: [3, 4, 5, 6, 7],
    dates: null,
    price: [12, 11, 10, 11, 12],
    equity: [1, 0.9, 0.8, 0.7, 0.66],
    benchmark: [1, 0.9, 0.8, 0.9, 1],
    drawdown: [0, 0.1, 0.2, 0.3, 0.34],
    position: [1, 1, -1, -1, 1],
  },
  notes: ["Long only: a short signal means no position."],
  assumptions: [{ id: "delay", statement: "Traded at the next close." }],
  checks: [],
  method_note: "Tested against hand-worked fractions.",
  metadata: {} as BacktestResponse["metadata"],
};

function respond(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => vi.unstubAllGlobals());

function renderWithData() {
  return render(
    <QuantDataProvider>
      <Chosen />
      <BacktestLab />
    </QuantDataProvider>,
  );
}

describe("strategyFrom", () => {
  it("builds each rule or says what to fix", () => {
    expect(strategyFrom("buy_and_hold", "", "", "")).toEqual({ kind: "buy_and_hold" });
    expect(strategyFrom("momentum", "20", "", "")).toEqual({ kind: "momentum", lookback: 20 });
    expect(strategyFrom("momentum", "0", "", "")).toMatch(/lookback/);
    expect(strategyFrom("ma_crossover", "10", "50", "")).toEqual({
      kind: "ma_crossover",
      fast: 10,
      slow: 50,
    });
    expect(strategyFrom("ma_crossover", "50", "50", "")).toMatch(/shorter than the slow/);
    expect(strategyFrom("mean_reversion", "20", "", "1.5")).toEqual({
      kind: "mean_reversion",
      window: 20,
      entry: 1.5,
    });
    expect(strategyFrom("mean_reversion", "20", "", "6")).toMatch(/0.25 to 5/);
    expect(strategyFrom("mean_reversion", "4", "", "1")).toMatch(/5 to 1,000/);
  });
});

describe("breakEven", () => {
  it("states every status in words", () => {
    expect(breakEven({ ...STRATEGY, break_even_status: "value", break_even_bps: 15.9 })).toBe(
      "15.9 bps",
    );
    expect(breakEven({ ...STRATEGY, break_even_status: "no_trades" })).toMatch(/no trades/);
    expect(breakEven(STRATEGY)).toMatch(/loses before costs/);
    expect(breakEven({ ...STRATEGY, break_even_status: "above_range" })).toBe("above 500 bps");
    expect(breakEven({ ...STRATEGY, break_even_status: "ruined" })).toMatch(/ruined/);
  });
});

describe("BacktestLab", () => {
  it("asks for a dataset first", async () => {
    render(
      <QuantDataProvider>
        <BacktestLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("backtest-needs-profile")).toBeInTheDocument();
  });

  it("sends the request and shows the strategy beside buy-and-hold", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(RESULT));
    vi.stubGlobal("fetch", fetchMock);
    renderWithData();
    expect(await screen.findByTestId("backtest-dataset")).toHaveTextContent("prices.csv");
    await user.selectOptions(screen.getByLabelText(/^Price column/), "price");
    await user.selectOptions(screen.getByLabelText(/^Date column/), "date");
    await user.click(screen.getByRole("button", { name: "Run the backtest" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/backtest\/run$/);
    expect(JSON.parse(String(init.body))).toEqual({
      source: { kind: "sample", sample_id: "momentum_prices" },
      options: DATASET.options,
      recipe: { steps: [] },
      column: "price",
      time_column: "date",
      strategy: { kind: "momentum", lookback: 20 },
      direction: "long_only",
      cost_bps: 10,
      periods_per_year: null,
      save_experiment: false,
    });

    const table = await screen.findByTestId("backtest-metrics");
    const total = within(table).getByRole("row", { name: /^Total return/ });
    expect(total).toHaveTextContent("-33.85%"); // 1323/2000 - 1
    expect(total).toHaveTextContent("-1.00%"); // 0.99 x 12/12 - 1
    expect(within(table).getByRole("row", { name: /^Break-even/ })).toHaveTextContent(
      "loses before costs",
    );
    expect(table).toHaveTextContent("252 a year (suggested from the dates)");
    expect(screen.getByText(/assumes the period returns are/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^Equity/ })).toBeVisible();
    expect(screen.getByRole("img", { name: /drawdown and position/ })).toBeVisible();
    expect(screen.getByTestId("backtest-notes")).toHaveTextContent("Long only");
    expect(screen.queryByTestId("backtest-ruined")).toBeNull();
  });

  it("says when a run was ruined", async () => {
    const user = userEvent.setup();
    const ruined: BacktestResponse = {
      ...RESULT,
      ruined: { period: 4, source_row: 5, date: "2024-01-05" },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond(ruined)),
    );
    renderWithData();
    await user.selectOptions(await screen.findByLabelText(/^Price column/), "price");
    await user.selectOptions(screen.getByLabelText(/^Date column/), "date");
    await user.click(screen.getByRole("button", { name: "Run the backtest" }));
    expect(await screen.findByTestId("backtest-ruined")).toHaveTextContent(
      "Ruined at row 5 (2024-01-05)",
    );
  });

  it("asks for periods per year without a date column, and checks the windows", async () => {
    const user = userEvent.setup();
    renderWithData();
    await user.selectOptions(await screen.findByLabelText(/^Price column/), "price");
    expect(screen.getByRole("alert")).toHaveTextContent(/give the periods per year/);
    expect(screen.getByRole("button", { name: "Run the backtest" })).toBeDisabled();
    await user.type(screen.getByLabelText(/^Periods per year/), "252");
    await user.selectOptions(screen.getByLabelText(/^Rule/), "ma_crossover");
    await user.clear(screen.getByLabelText(/^Fast window/));
    await user.type(screen.getByLabelText(/^Fast window/), "60");
    expect(screen.getByRole("alert")).toHaveTextContent(/shorter than the slow/);
  });

  it("restores a saved run's settings from ?run and says what to choose", async () => {
    window.history.pushState({}, "", "/quant/backtest?run=abcdef123456");
    const stored = {
      run_id: "abcdef123456",
      model_id: "quant.backtest.run",
      created_at: "2026-12-11T08:00:00Z",
      summary: { source: "upload", sample_id: null },
      inputs: {
        dataset: { sha256: "0".repeat(64), byte_size: 1 },
        options: DATASET.options,
        recipe: { sha256: "0".repeat(64), steps: 0 },
        column: 1,
        time_column: 0,
        strategy: { kind: "mean_reversion", window: 15, entry: 1.25 },
        direction: "long_short",
        cost_bps: 7.5,
        periods_per_year: 250,
      },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond(stored)),
    );
    renderWithData();
    expect(await screen.findByTestId("backtest-reopened")).toHaveTextContent(
      "price column 2, date column 1",
    );
    expect(screen.getByLabelText(/^Rule/)).toHaveValue("mean_reversion");
    expect(screen.getByLabelText(/^Window/)).toHaveValue("15");
    expect(screen.getByLabelText(/^Entry threshold/)).toHaveValue("1.25");
    expect(screen.getByLabelText(/^Cost per unit/)).toHaveValue("7.5");
    expect(screen.getByLabelText(/^Periods per year/)).toHaveValue("250");
    expect(screen.getByLabelText(/long and short/)).toBeChecked();
    window.history.pushState({}, "", "/");
  });
});
