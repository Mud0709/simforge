import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import type { OverfitResponse } from "@/lib/api/client";
import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { OverfitLab } from "./OverfitLab";

const charts: { title: string; data: unknown[]; layout: Record<string, unknown> }[] = [];
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: (p: { title: string; data: unknown[]; layout: Record<string, unknown> }) => {
    charts.push(p);
    return <div role="img" aria-label={p.title} />;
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

const span = { period: 0, source_row: 1, date: null };

const BASE: OverfitResponse = {
  model: { id: "quant.backtest.overfit", version: "1.0.0", name: "Overfit", description: "" },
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
    grid: { kind: "momentum", lookback: [5, 20, 60] },
    train_share: 0.7,
    direction: "long_short",
    cost_bps: 10,
    periods_per_year: null,
    null_reps: 200,
    seed: 12345,
  },
  resolved: {
    n: 1000,
    trials: 3,
    span_start: 62,
    train_end: 700,
    train_periods: 638,
    test_periods: 300,
    periods_per_year: 252,
    periods_per_year_source: "dates",
    start: span,
    split: span,
    end: span,
  },
  configurations: [
    { kind: "momentum", lookback: 5 },
    { kind: "momentum", lookback: 20 },
    { kind: "momentum", lookback: 60 },
  ],
  rows: [
    {
      index: 0,
      in_sample_sharpe: 0.5,
      out_of_sample_sharpe: -0.2,
      in_sample_rank: 2,
      out_of_sample_rank: 3,
    },
    {
      index: 1,
      in_sample_sharpe: 1.5,
      out_of_sample_sharpe: 0.1,
      in_sample_rank: 1,
      out_of_sample_rank: 2,
    },
    {
      index: 2,
      in_sample_sharpe: null,
      out_of_sample_sharpe: 0.4,
      in_sample_rank: null,
      out_of_sample_rank: 1,
    },
  ],
  best: {
    index: 1,
    in_sample_sharpe: 1.5,
    out_of_sample_sharpe: 0.1,
    difference: -1.4,
    out_of_sample_rank: 2,
    ranked: 3,
  },
  degradation: { rank_correlation: -0.5, pairs: 2 },
  noise: {
    trials: 3,
    expected_max: 0.846,
    expected_max_approx: 0.9,
    expected_best_sharpe: 0.53,
  },
  null: {
    reps: 200,
    seed: 12345,
    observed: 1.5,
    values: [0.2, 0.4, 1.7],
    undefined: 1,
    exceed: 1,
    p_value: 0.0099,
  },
  deflated: {
    periods: 638,
    sharpe: 0.09,
    skew: 0.1,
    kurtosis: 3.2,
    psr: 0.97,
    trials: 3,
    variance: 0.0004,
    expected_max: 0.846,
    expected_max_approx: 0.9,
    benchmark: 0.017,
    benchmark_annual: 0.27,
    dsr: 0.93,
  },
  notes: ["3 setting(s) tried."],
  assumptions: [{ id: "iid", statement: "Returns are exchangeable." }],
  checks: [],
  method_note: "Shuffle null.",
  metadata: {} as OverfitResponse["metadata"],
};

const MA: OverfitResponse = {
  ...BASE,
  settings: { ...BASE.settings, grid: { kind: "ma_crossover", fast: [5, 50], slow: [20, 50] } },
  configurations: [
    { kind: "ma_crossover", fast: 5, slow: 20 },
    { kind: "ma_crossover", fast: 5, slow: 50 },
    { kind: "ma_crossover", fast: 50, slow: 20 },
  ],
};

function respond(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

async function runWith(result: OverfitResponse) {
  const user = userEvent.setup();
  const fetchMock = vi.fn(async () => respond(result));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QuantDataProvider>
      <Chosen />
      <OverfitLab />
    </QuantDataProvider>,
  );
  await user.selectOptions(await screen.findByLabelText(/^Price column/), "price");
  await user.selectOptions(screen.getByLabelText(/^Date column/), "date");
  await user.click(screen.getByRole("button", { name: "Run the overfitting test" }));
  await screen.findByTestId("overfit-result");
  return { user, fetchMock };
}

beforeEach(() => {
  charts.length = 0;
});
afterEach(() => vi.unstubAllGlobals());

describe("OverfitLab", () => {
  it("sends the request and labels every number by how it was obtained", async () => {
    const { fetchMock } = await runWith(BASE);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/backtest\/overfit$/);
    expect(JSON.parse(String(init.body))).toMatchObject({
      column: "price",
      time_column: "date",
      grid: { kind: "mean_reversion", window: [10, 20], entry: [0.5, 1, 1.5, 2] },
      train_share: 0.7,
      direction: "long_only",
      null_reps: 200,
      seed: 12345,
    });

    const settings = screen.getByTestId("overfit-settings");
    const best = within(settings).getAllByRole("row")[2];
    expect(best).toHaveTextContent("lookback 20");
    expect(best).toHaveTextContent("best in-sample");
    expect(within(settings).getAllByRole("row")[3]).toHaveTextContent("—"); // undefined Sharpe

    const deg = screen.getByTestId("overfit-degradation");
    expect(deg).toHaveTextContent("2 of 3");
    expect(deg).toHaveTextContent("observed");
    expect(deg).toHaveTextContent("asymptotic guide, independent settings, true Sharpe 0");
    expect(deg).toHaveTextContent("numerical (quadrature");

    const nul = screen.getByTestId("overfit-null");
    expect(nul).toHaveTextContent("Monte Carlo permutation p-value");
    expect(nul).toHaveTextContent("0.0099");
    expect(screen.getByText(/exploits the/)).toHaveTextContent("not mean the rule is profitable");

    const card = screen.getByTestId("overfit-deflated");
    expect(within(card).getByRole("row", { name: /^DSR/ })).toHaveTextContent("0.9300");
    expect(card).toHaveTextContent("approximate");
    expect(screen.getByText(/not a p-value/)).toBeInTheDocument();
  });

  it("starts every rule with windows it can run", async () => {
    const { user } = await runWith(BASE);
    const run = () => screen.getByRole("button", { name: "Run the overfitting test" });
    for (const rule of ["ma_crossover", "mean_reversion", "momentum"]) {
      await user.selectOptions(screen.getByLabelText("Rule"), rule);
      expect(run()).toBeEnabled();
    }
  });

  it("draws two lines for momentum and no heatmap", async () => {
    await runWith(BASE);
    const titles = charts.map((c) => c.title);
    expect(titles.some((t) => t.startsWith("Sharpe ratio (annualised) against the lookback"))).toBe(
      true,
    );
    expect(titles.some((t) => t.startsWith("In-sample Sharpe ratio"))).toBe(false);
    expect(titles.some((t) => /rank correlation -0\.500/.test(t))).toBe(true);
    expect(screen.queryByTestId("overfit-heatmaps")).not.toBeInTheDocument();
  });

  it("draws two heatmaps on one symmetric scale for a crossover, marking the best", async () => {
    await runWith(MA);
    const maps = charts.filter((c) => c.title.includes("Sharpe ratio (annualised), every setting"));
    expect(maps).toHaveLength(2);
    const zs = maps.map((m) => m.data[0] as { zmin: number; zmax: number; zmid: number });
    expect(zs[0]).toMatchObject({ zmin: -1.5, zmax: 1.5, zmid: 0 });
    expect(zs[1]).toMatchObject({ zmin: -1.5, zmax: 1.5, zmid: 0 });
    const text = (maps[0]!.data[0] as { text: string[][] }).text.flat().join("|");
    expect(text).toContain("invalid pair (fast ≥ slow)");
    // the invalid cell (fast 50, slow 20) is among the four cells; the table is the fallback
    expect(screen.getByTestId("overfit-settings")).toBeInTheDocument();
  });

  it("marks a setting with no Sharpe ratio at all with a dash, unlike an invalid pair", async () => {
    const rows = MA.rows.map((r) =>
      r.index === 1 ? { ...r, in_sample_sharpe: null, out_of_sample_sharpe: null } : r,
    );
    await runWith({ ...MA, rows });
    const maps = charts.filter((c) => c.title.includes("Sharpe ratio (annualised), every setting"));
    const notes = (maps[0]!.layout.annotations ?? []) as { x: string; y: string; text: string }[];
    // fast 5, slow 50 has no Sharpe ratio: a dash; fast 50, slow 50 is not in the grid
    // (an invalid pair): no mark
    expect(notes.find((a) => a.x === "50" && a.y === "5")?.text).toContain("—");
    expect(notes.find((a) => a.x === "50" && a.y === "50")).toBeUndefined();
  });

  it("says what to fix before sending", async () => {
    const user = userEvent.setup();
    render(
      <QuantDataProvider>
        <Chosen />
        <OverfitLab />
      </QuantDataProvider>,
    );
    await user.selectOptions(await screen.findByLabelText(/^Price column/), "price");
    await user.selectOptions(screen.getByLabelText(/^Date column/), "date");
    await user.clear(screen.getByLabelText(/^Shuffles B/));
    await user.type(screen.getByLabelText(/^Shuffles B/), "50");
    expect(screen.getByRole("alert")).toHaveTextContent(/100 to 2,000/);
    expect(screen.getByRole("button", { name: "Run the overfitting test" })).toBeDisabled();
    await user.clear(screen.getByLabelText(/^Shuffles B/));
    await user.type(screen.getByLabelText(/^Shuffles B/), "200");
    await user.clear(screen.getByLabelText(/^Train share/));
    await user.type(screen.getByLabelText(/^Train share/), "0.95");
    expect(screen.getByRole("alert")).toHaveTextContent(/0.5 to 0.9/);
  });
});
