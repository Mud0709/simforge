import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import type { SharpeCoverageResponse, WalkForwardResponse } from "@/lib/api/client";
import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import {
  OutOfSampleLab,
  SharpeCoverageLab,
  gridFrom,
  gridSize,
  parseList,
  settingLabel,
} from "./OutOfSampleLab";

vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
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

type Metrics = WalkForwardResponse["out_of_sample"];
const OOS: Metrics = {
  periods: 250,
  total_return: 0.125,
  annual_return: 0.126,
  volatility: 0.15,
  sharpe: 0.8,
  max_drawdown: 0.1,
  turnover: 4,
  exposure: 1,
  hit_rate: 0.52,
  trades: 9,
  break_even_bps: 31.5,
  break_even_status: "value",
  label: "point_estimate",
};

const RESULT: WalkForwardResponse = {
  model: {
    id: "quant.backtest.walk_forward",
    version: "1.0.0",
    name: "Out-of-sample backtest",
    description: "",
  },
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
  n_rows: 1000,
  column: { index: 1, name: "price" },
  time_column: { index: 0, name: "date" },
  settings: {
    grid: { kind: "momentum", lookback: [5, 10, 20, 40, 60] },
    split: { kind: "walk_forward", train: 250, test: 125, anchored: false },
    direction: "long_short",
    cost_bps: 10,
    periods_per_year: null,
    bootstrap_reps: 1000,
    block: null,
    seed: 12345,
  },
  resolved: {
    n: 1000,
    configurations: 5,
    span_start: 62,
    folds: 2,
    periods: 250,
    periods_per_year: 252,
    periods_per_year_source: "dates",
    block: 7,
    block_source: "rule",
    start: { period: 311, source_row: 312, date: "2025-03-01" },
    end: { period: 999, source_row: 1000, date: "2027-10-29" },
  },
  configurations: [
    { kind: "momentum", lookback: 5 },
    { kind: "momentum", lookback: 10 },
    { kind: "momentum", lookback: 20 },
    { kind: "momentum", lookback: 40 },
    { kind: "momentum", lookback: 60 },
  ],
  folds: [
    {
      index: 0,
      train_start: 62,
      train_end: 312,
      test_start: 312,
      test_end: 437,
      chosen: 2,
      train_sharpe: 2.5,
      test_sharpe: 1.1,
    },
    {
      index: 1,
      train_start: 187,
      train_end: 437,
      test_start: 437,
      test_end: 562,
      chosen: 4,
      train_sharpe: 3.0,
      test_sharpe: -0.4,
    },
  ],
  out_of_sample: OOS,
  benchmark: { ...OOS, total_return: 0.05, sharpe: 0.3, trades: 1 },
  uncertainty: {
    sharpe: 0.8,
    mean_return: 0.12,
    skew: 0.1,
    kurtosis: 3.2,
    lo_se: 1.02,
    lo_interval: [-1.2, 2.8],
    mertens_se: 1.01,
    mertens_interval: [-1.18, 2.78],
    bootstrap: {
      reps: 1000,
      block: 7,
      constant: 0,
      sharpe: [-1.4, 2.9],
      mean_return: [-0.2, 0.4],
      max_drawdown: [0.05, 0.3],
    },
  },
  ruined: null,
  plot: {
    k: 1,
    cap: 2000,
    thinned: false,
    positions: [311, 312],
    source_rows: [312, 313],
    dates: null,
    price: [10, 11],
    equity: [1, 1.1],
    benchmark: [1, 1.05],
    drawdown: [0, 0],
    position: [1, 1],
  },
  notes: ["5 setting(s) tried in each of 2 fold(s)."],
  assumptions: [{ id: "selection", statement: "Best in-sample Sharpe ratio wins." }],
  checks: [],
  method_note: "Causal engine.",
  metadata: {} as WalkForwardResponse["metadata"],
};

const COVERAGE: SharpeCoverageResponse = {
  first_intervals: [
    { method: "lo", truth: 0.1, low: [-0.9, 0.35], high: [1.1, 0.6], contains: [true, false] },
  ],
  model: {
    id: "quant.backtest.walk_forward.coverage",
    version: "1.0.0",
    name: "",
    description: "",
  },
  scenario: "ar1",
  sharpe: 0.1,
  n: 250,
  replications: 1000,
  bootstrap: false,
  bootstrap_reps: 200,
  block: null,
  seed: 12345,
  rows: [
    {
      row: "lo",
      hits: 838,
      coverage: 0.838,
      limit_is_nominal: false,
      limit: 0.8496,
      limit_note: "Not 95 %.",
      label: "asymptotic",
      band_low: null,
      band_high: null,
    },
    {
      row: "mertens",
      hits: 839,
      coverage: 0.839,
      limit_is_nominal: false,
      limit: 0.8496,
      limit_note: "Not 95 %.",
      label: "asymptotic",
      band_low: null,
      band_high: null,
    },
  ],
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as SharpeCoverageResponse["metadata"],
};

function respond(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("parseList and gridFrom", () => {
  it("reads lists, sorts them and drops repeats", () => {
    expect(parseList("20, 5 10;5", 1, 1000, true)).toEqual([5, 10, 20]);
    expect(parseList("", 1, 1000, true)).toBe("empty");
    expect(parseList("5, x", 1, 1000, true)).toBe("bad");
    expect(parseList("0", 1, 1000, true)).toBe("bad");
    expect(parseList("1.5", 1, 1000, true)).toBe("bad"); // whole numbers only
    expect(parseList("1.5, 0.25", 0.25, 5, false)).toEqual([0.25, 1.5]);
    expect(parseList(Array.from({ length: 21 }, (_, i) => i + 1).join(","), 1, 1000, true)).toBe(
      "bad",
    );
  });

  it("builds each grid or says what to fix", () => {
    expect(gridFrom("momentum", "10, 5", "", "")).toEqual({ kind: "momentum", lookback: [5, 10] });
    expect(gridFrom("ma_crossover", "10, 60", "50", "")).toEqual({
      kind: "ma_crossover",
      fast: [10, 60],
      slow: [50],
    });
    expect(gridFrom("ma_crossover", "60", "50", "")).toMatch(/shorter than a slow/);
    expect(gridFrom("mean_reversion", "20", "", "1, 2")).toEqual({
      kind: "mean_reversion",
      window: [20],
      entry: [1, 2],
    });
    expect(gridFrom("mean_reversion", "20", "", "6")).toMatch(/0.25 to 5/);
  });

  it("counts settings: only fast-below-slow pairs for a crossover", () => {
    // fast 10 pairs with 50 and 100; fast 60 only with 100: 3 settings.
    expect(gridSize({ kind: "ma_crossover", fast: [10, 60], slow: [50, 100] })).toBe(3);
    expect(gridSize({ kind: "mean_reversion", window: [10, 20], entry: [1, 2, 3] })).toBe(6);
    expect(settingLabel({ kind: "ma_crossover", fast: 10, slow: 50 })).toBe("fast 10, slow 50");
    expect(settingLabel(undefined)).toBe("—");
  });
});

describe("OutOfSampleLab", () => {
  it("sends the request and shows folds, in- and out-of-sample, and labelled intervals", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(RESULT));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QuantDataProvider>
        <Chosen />
        <OutOfSampleLab />
      </QuantDataProvider>,
    );
    await user.selectOptions(await screen.findByLabelText(/^Price column/), "price");
    await user.selectOptions(screen.getByLabelText(/^Date column/), "date");
    expect(screen.getByTestId("oos-grid-size")).toHaveTextContent("5 setting(s)");
    await user.click(screen.getByRole("button", { name: "Run the out-of-sample test" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/backtest\/walk-forward$/);
    expect(JSON.parse(String(init.body))).toMatchObject({
      column: "price",
      time_column: "date",
      grid: { kind: "momentum", lookback: [5, 10, 20, 40, 60] },
      split: { kind: "walk_forward", train: 250, test: 125, anchored: false },
      direction: "long_short",
      cost_bps: 10,
      bootstrap_reps: 1000,
      block: null,
      seed: 12345,
    });

    const folds = await screen.findByTestId("oos-folds");
    const first = within(folds).getAllByRole("row")[1];
    expect(first).toHaveTextContent("lookback 20");
    expect(first).toHaveTextContent("2.5"); // in-sample
    expect(first).toHaveTextContent("1.1"); // out-of-sample, side by side
    const intervals = screen.getByTestId("oos-intervals");
    expect(within(intervals).getByRole("row", { name: /^Lo/ })).toHaveTextContent("asymptotic");
    expect(within(intervals).getByRole("row", { name: /bootstrap, Sharpe/ })).toHaveTextContent(
      "approximate",
    );
    expect(within(intervals).getByRole("row", { name: /drawdown/ })).toHaveTextContent(
      "illustrative only",
    );
    expect(screen.getByTestId("oos-metrics")).toHaveTextContent("12.50%");
    expect(within(intervals).getByRole("row", { name: /mean period return/ })).toHaveTextContent(
      "not compounded: 12.00%",
    );
  });

  it("checks the split before sending", async () => {
    const user = userEvent.setup();
    render(
      <QuantDataProvider>
        <Chosen />
        <OutOfSampleLab />
      </QuantDataProvider>,
    );
    await user.selectOptions(await screen.findByLabelText(/^Price column/), "price");
    await user.selectOptions(screen.getByLabelText(/^Date column/), "date");
    await user.clear(screen.getByLabelText(/^Train window/));
    await user.type(screen.getByLabelText(/^Train window/), "10");
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 20/);
    expect(screen.getByRole("button", { name: "Run the out-of-sample test" })).toBeDisabled();
  });

  it("labels simulated coverage as observed and shows each large-n limit", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond(COVERAGE)),
    );
    render(
      <QuantDataProvider>
        <SharpeCoverageLab />
      </QuantDataProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Run coverage simulation" }));
    const table = await screen.findByTestId("sharpe-coverage-table");
    expect(table).toHaveTextContent("Coverage (observed)");
    const lo = within(table).getByRole("row", { name: /^Lo/ });
    expect(lo).toHaveTextContent("83.80%");
    expect(lo).toHaveTextContent("Not 95 %.");
    expect(lo).toHaveTextContent("95% is not the limit here");
    expect(lo).toHaveTextContent("84.96%"); // the derived large-n limit
  });
});
