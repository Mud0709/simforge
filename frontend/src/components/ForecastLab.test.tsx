import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import type { ForecastCoverageResponse, ForecastResponse } from "@/lib/api/client";
import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { ForecastCoverageLab, ForecastLab, recent } from "./ForecastLab";

const traces: { title: string; names: string[] }[] = [];
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, data }: { title: string; data: { name?: string }[] }) => {
    traces.push({ title, names: data.map((d) => d.name ?? "") });
    return <div role="img" aria-label={title} />;
  },
}));

const DATASET: ChosenDataset = {
  label: "prices.csv",
  sha256: "f".repeat(64),
  source: { kind: "sample", sample_id: "random_walk_prices" },
  options: { delimiter: "comma", missing_markers: ["NA"], column_types: [] },
  columns: ["date", "price"],
};

function Chosen() {
  const { setDataset } = useQuantData();
  useEffect(() => setDataset(DATASET), [setDataset]);
  return null;
}

/**
 * The backend's hand example y = 3, 5, 4, 6, 8 (T = 5, below the server's minimum of 20: this
 * response only checks what the page shows). Naive: point 8, sigma_hat² = 13/4, so the 95 %
 * interval at step 1 is 8 ± 1.96·√3.25 = 8 ± 3.533.
 */
const RESULT: ForecastResponse = {
  model: { id: "quant.series.forecast", version: "1.0.0", name: "Forecasting", description: "" },
  dataset: {
    source: "sample",
    sample_id: "random_walk_prices",
    sha256: "ab",
    byte_size: 1,
    had_bom: false,
  },
  options: DATASET.options,
  recipe_sha256: "cd".repeat(32),
  recipe_steps: 0,
  n_rows: 5,
  column: { index: 1, name: "price" },
  time_column: null,
  settings: {
    log: false,
    horizon: null,
    period: null,
    methods: null,
    ar_order: null,
    origins: 20,
    initial: null,
  },
  resolved: {
    t: 5,
    horizon: 2,
    methods: ["naive", "ar"],
    initial: 3,
    origins_used: 2,
    benchmark: "naive",
  },
  plot: {
    k: 1,
    cap: 5000,
    positions: [0, 1, 2, 3, 4],
    source_rows: [1, 2, 3, 4, 5],
    dates: null,
    values: [3, 5, 4, 6, 8],
  },
  forecasts: [
    {
      method: "naive",
      point: [8, 8],
      point_label: "mean",
      intervals: [
        { level: 0.8, lower: [5.69, 4.73], upper: [10.31, 11.27] },
        { level: 0.95, lower: [4.467, 3.003], upper: [11.533, 12.997] },
      ],
      sigma: 1.803,
      label: "approximate",
    },
    {
      method: "ar",
      point: [7.5, 7.1],
      point_label: "mean",
      intervals: [
        { level: 0.8, lower: [6, 5], upper: [9, 9.2] },
        { level: 0.95, lower: [5, 4], upper: [10, 10.2] },
      ],
      sigma: 1.2,
      label: "approximate",
    },
  ],
  ar: {
    order: 1,
    chosen_by: "aic",
    aics: [1.5],
    n_eff: 4,
    coefficients: [
      { name: "intercept", estimate: 2.5, se: 1.1 },
      { name: "lag 1", estimate: 0.6, se: 0.2 },
    ],
    sigma: 1.2,
    largest_root: 0.6,
    stationary: true,
    ljung_box_h: 1,
    ljung_box_df: null,
    ljung_box_statistic: null,
    ljung_box_p: null,
  },
  evaluation: {
    origins: [3, 3],
    initial: 3,
    benchmark: "naive",
    scores: [
      {
        method: "naive",
        mae: 1,
        rmse: 1,
        mase: 0.5,
        step_mae: [1, 1],
        forecasts: 2,
        failed: 0,
        mase_dropped: 0,
        worse_than_benchmark: null,
      },
      {
        method: "ar",
        mae: 2,
        rmse: 2.2,
        mase: 1.1,
        step_mae: [1.5, 2.5],
        forecasts: 2,
        failed: 0,
        mase_dropped: 0,
        worse_than_benchmark: true,
      },
    ],
  },
  notes: ["No date column: the file's row order is taken as the time order."],
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as ForecastResponse["metadata"],
};

const COVERAGE: ForecastCoverageResponse = {
  first_intervals: [
    { method: "naive", truth: 0, low: [-1, 0.25], high: [1, 0.5], contains: [true, false] },
  ],
  model: {
    id: "quant.series.forecast.coverage",
    version: "1.0.0",
    name: "Coverage",
    description: "",
  },
  scenario: "random_walk",
  n: 30,
  horizon: 1,
  replications: 5000,
  level: 0.95,
  seed: 12345,
  rows: [
    {
      row: "naive_known_sigma",
      hits: 4760,
      coverage: 0.952,
      exact: 0.95,
      band_low: 0.9418,
      band_high: 0.958,
      label: "exact",
    },
    {
      row: "naive",
      hits: 4700,
      coverage: 0.94,
      exact: 0.9402,
      band_low: 0.931,
      band_high: 0.949,
      label: "exact",
    },
  ],
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as ForecastCoverageResponse["metadata"],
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
      <ForecastLab />
    </QuantDataProvider>,
  );
}

describe("ForecastLab", () => {
  it("asks for a dataset first", async () => {
    render(
      <QuantDataProvider>
        <ForecastLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("forecast-needs-profile")).toBeInTheDocument();
  });

  it("sends the defaults as null and shows forecasts, accuracy and the AR", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(RESULT));
    vi.stubGlobal("fetch", fetchMock);
    renderWithData();
    expect(await screen.findByTestId("forecast-dataset")).toHaveTextContent("prices.csv");
    await user.selectOptions(screen.getByLabelText(/^Column/), "price");
    // Seasonal naive needs a period: not offered without one.
    expect(screen.getByLabelText(/^seasonal naive/)).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Forecast" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/series\/forecast$/);
    expect(JSON.parse(String(init.body))).toEqual({
      source: { kind: "sample", sample_id: "random_walk_prices" },
      options: DATASET.options,
      recipe: { steps: [] },
      column: "price",
      time_column: null,
      log: false,
      horizon: null,
      period: null,
      methods: null,
      ar_order: null,
      origins: 20,
      initial: null,
      save_experiment: false,
    });

    expect(await screen.findByTestId("forecast-result")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "price and 2-step forecasts" })).toBeVisible();
    // The AR's bands are shown first when there is an AR.
    expect(screen.getByLabelText(/^Show the intervals of/)).toHaveValue("ar");
    const chart = traces.filter((t) => t.title === "price and 2-step forecasts").at(-1)!;
    expect(chart.names).toEqual([
      "From recent values (AR), 95% interval",
      "From recent values (AR), 80% interval",
      "price",
      "Last value repeated (naive)",
      "From recent values (AR)",
    ]);
    await user.click(screen.getByText("Full results, checks and assumptions"));
    const table = within(screen.getByTestId("forecast-table"));
    const step1 = within(table.getByRole("row", { name: /^1/ })).getAllByRole("cell");
    expect(step1.map((c) => c.textContent)).toEqual(["8", "7.5"]);
    const accuracy = within(screen.getByTestId("forecast-accuracy"));
    expect(accuracy.getByText(/not a general ranking/)).toBeVisible();
    expect(accuracy.getByRole("row", { name: /^naive/ })).toHaveTextContent("the benchmark");
    expect(accuracy.getByRole("row", { name: /^AR/ })).toHaveTextContent("worse than naive");
    expect(screen.getByTestId("forecast-ar")).toHaveTextContent("chosen by AIC");
    expect(screen.getByTestId("forecast-ljung-box")).toHaveTextContent("not computed");

    await user.type(screen.getByLabelText(/^Horizon/), "5");
    expect(screen.getByRole("status")).toHaveTextContent("forecast again");
  });

  it("sends the chosen methods in a fixed order and refuses bad numbers", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(RESULT));
    vi.stubGlobal("fetch", fetchMock);
    renderWithData();
    await screen.findByTestId("forecast-dataset");
    await user.selectOptions(screen.getByLabelText(/^Column/), "price");
    await user.type(screen.getByLabelText(/^AR order/), "25");
    expect(screen.getByRole("alert")).toHaveTextContent("from 1 to 24");
    expect(screen.getByRole("button", { name: "Forecast" })).toBeDisabled();
    await user.clear(screen.getByLabelText(/^AR order/));
    await user.type(screen.getByLabelText(/^Seasonal period/), "12");
    await user.click(screen.getByLabelText(/^AR\(p\)/));
    await user.click(screen.getByLabelText(/^seasonal naive/));
    await user.click(screen.getByLabelText(/^Forecast the log/));
    await user.clear(screen.getByLabelText(/^Evaluation origins/));
    await user.type(screen.getByLabelText(/^Evaluation origins/), "0");
    await user.click(screen.getByRole("button", { name: "Forecast" }));
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      methods: ["seasonal_naive", "ar"],
      period: 12,
      log: true,
      origins: 0,
    });
  });

  it("labels log forecasts as medians", async () => {
    const user = userEvent.setup();
    const logged = structuredClone(RESULT);
    logged.settings.log = true;
    for (const f of logged.forecasts) f.point_label = "median";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond(logged)),
    );
    renderWithData();
    await screen.findByTestId("forecast-dataset");
    await user.selectOptions(screen.getByLabelText(/^Column/), "price");
    await user.click(screen.getByRole("button", { name: "Forecast" }));
    expect(await screen.findByTestId("forecast-table")).toHaveTextContent("medians, from the log");
    const chart = traces.filter((t) => t.title === "price and 2-step forecasts").at(-1)!;
    expect(chart.names).toContain("Last value repeated (naive), median");
  });

  it("keeps a ticked seasonal naive untickable after the period is cleared", async () => {
    const user = userEvent.setup();
    renderWithData();
    await screen.findByTestId("forecast-dataset");
    await user.selectOptions(screen.getByLabelText(/^Column/), "price");
    await user.type(screen.getByLabelText(/^Seasonal period/), "12");
    await user.click(screen.getByLabelText(/^seasonal naive/));
    await user.clear(screen.getByLabelText(/^Seasonal period/));
    expect(screen.getByRole("alert")).toHaveTextContent("needs a period");
    const box = screen.getByLabelText(/^seasonal naive/);
    expect(box).toBeEnabled();
    await user.click(box);
    expect(box).toBeDisabled();
    expect(screen.getByRole("button", { name: "Forecast" })).toBeEnabled();
  });

  it("runs the coverage simulation without a dataset and shows exact coverage", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(COVERAGE));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QuantDataProvider>
        <ForecastCoverageLab />
      </QuantDataProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Run coverage simulation" }));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/series\/forecast\/coverage$/);
    expect(JSON.parse(String(init.body))).toEqual({
      scenario: "random_walk",
      n: 30,
      horizon: 1,
      replications: 5000,
      level: 0.95,
      seed: 12345,
      save_experiment: false,
    });
    const table = within(await screen.findByTestId("forecast-coverage-table"));
    expect(table.getByRole("row", { name: /true σ/ })).toHaveTextContent("95.2%");
    expect(table.getByRole("row", { name: /estimated σ/ })).toHaveTextContent("94.0%");
  });
});

describe("where a long forecast graph opens", () => {
  // 400 values 0, 1, 2, … and two forecasts of 500.
  const values = Array.from({ length: 400 }, (_, i) => i);
  const data = [
    { x: values, y: values },
    { x: [400, 401], y: [500, 500] },
  ];

  it("shows the last 60 values and every forecast, with a little room", () => {
    // From 400 − 60 = 340 to 402; heights 340 to 500, and 5% of 160 is 8.
    expect(recent(data, 400, 2)).toEqual({ x: [340, 402], y: [332, 508] });
  });

  it("shows a short series whole", () => {
    expect(recent(data, 80, 2)).toBeNull();
  });
});
