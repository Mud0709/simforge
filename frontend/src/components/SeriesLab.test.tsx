import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import type { SeriesResponse } from "@/lib/api/client";
import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { SeriesLab, parseBounded } from "./SeriesLab";

vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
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
 * The hand example of the backend tests, x = 1, 3, 2, 5, 4, 6: mean 3.5, squared deviations
 * sum to 17.5 and the lag-1 products to 1.75, so r₁ = 0.1 (the server refuses fewer than 20
 * values; this response only checks what the page shows). White-noise band 1.96/√6 = 0.800.
 */
const RESULT: SeriesResponse = {
  model: { id: "quant.series.analyse", version: "1.0.0", name: "Time series", description: "" },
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
  n_rows: 6,
  column: { index: 1, name: "price" },
  time_column: { index: 0, name: "date" },
  transform: "none",
  settings: {
    window: null,
    annualise: null,
    lags: null,
    period: null,
    stl_robust: false,
    deterministic: "c",
  },
  summary: {
    n_levels: 6,
    n: 6,
    mean: 3.5,
    sd: 1.870829,
    window: 6,
    annualise: null,
    lags: 2,
    period: null,
    stl_robust: false,
    trend_window: null,
    low_pass_window: null,
  },
  plot: {
    k: 1,
    cap: 5000,
    positions: [0, 1, 2, 3, 4, 5],
    source_rows: [1, 2, 3, 4, 5, 6],
    dates: null,
    values: [1, 3, 2, 5, 4, 6],
    transformed: null,
    rolling_sd: [null, null, null, null, null, 1.870829],
    trend: null,
    seasonal: null,
    remainder: null,
  },
  autocorrelation: {
    acf: [0.1, -0.2],
    pacf: [0.1, null],
    white_noise_band: 0.800152,
    bartlett_band: [0.800152, 0.808],
    bands_label: "approximate",
  },
  ljung_box: { h: 1, statistic: 0.084, df: 1, p_value: 0.772, label: "asymptotic" },
  stationarity: {
    deterministic: "c",
    run: true,
    adf: {
      statistic: -3.9,
      p_value: 0.002,
      lags: 0,
      maxlag: 3,
      critical: {},
      note: null,
      label: "asymptotic",
    },
    kpss: {
      statistic: 0.1,
      p_value: null,
      p_bound: "above",
      bandwidth: 2,
      critical: {},
      note: null,
      label: "asymptotic",
    },
    reading: "stationary",
    note: null,
  },
  decomposed: false,
  statsmodels_version: "0.15.0",
  pandas_version: "3.0.0",
  notes: ["No date column: the file's row order is taken as the time order."],
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as SeriesResponse["metadata"],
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
      <SeriesLab />
    </QuantDataProvider>,
  );
}

describe("parseBounded", () => {
  it("reads empty as the default and refuses what the server would", () => {
    expect(parseBounded("", 2, 1000)).toBeNull();
    expect(parseBounded(" 20 ", 2, 1000)).toBe(20);
    expect(parseBounded("1", 2, 1000)).toBe("bad");
    expect(parseBounded("1001", 2, 1000)).toBe("bad");
    expect(parseBounded("2.5", 2, 1000)).toBe("bad");
    expect(parseBounded("-3", 2, 1000)).toBe("bad");
  });
});

describe("SeriesLab", () => {
  it("asks for a dataset first", async () => {
    render(
      <QuantDataProvider>
        <SeriesLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("series-needs-profile")).toBeInTheDocument();
  });

  it("sends the defaults as null and shows the autocorrelation and both tests", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(RESULT));
    vi.stubGlobal("fetch", fetchMock);
    renderWithData();
    expect(await screen.findByTestId("series-dataset")).toHaveTextContent("prices.csv");
    await user.selectOptions(screen.getByLabelText(/^Column/), "price");
    // Annualising is offered only for returns.
    expect(screen.queryByLabelText(/^Annualise/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Analyse" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/series\/analyse$/);
    expect(JSON.parse(String(init.body))).toEqual({
      source: { kind: "sample", sample_id: "random_walk_prices" },
      options: DATASET.options,
      recipe: { steps: [] },
      column: "price",
      time_column: null,
      transform: "none",
      window: null,
      annualise: null,
      lags: null,
      period: null,
      stl_robust: false,
      deterministic: "c",
      save_experiment: false,
    });

    expect(await screen.findByTestId("series-result")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Autocorrelation" })).toBeVisible();
    expect(screen.getByRole("img", { name: "Partial autocorrelation" })).toBeVisible();
    expect(screen.getByTestId("ljung-box")).toHaveTextContent(
      "Q = 0.084 on 1 degrees of freedom, p = 0.772 (asymptotic)",
    );
    const tests = within(screen.getByTestId("series-tests"));
    expect(tests.getByRole("row", { name: /^ADF/ })).toHaveTextContent("has a unit root");
    expect(tests.getByRole("row", { name: /^KPSS/ })).toHaveTextContent("> 0.10");
    expect(screen.getByTestId("series-reading")).toHaveTextContent("Stationary: ADF rejects");
    // No period: no decomposition section.
    expect(screen.queryByTestId("series-stl")).not.toBeInTheDocument();
    expect(screen.getByTestId("series-notes")).toHaveTextContent("row order");

    await user.type(screen.getByLabelText(/^Rolling window/), "5");
    expect(screen.getByRole("status")).toHaveTextContent("analyse again");
  });

  it("offers annualising for returns, robust STL with a period, and refuses a bad window", async () => {
    const user = userEvent.setup();
    const decomposed = structuredClone(RESULT);
    decomposed.decomposed = true;
    decomposed.summary.period = 2;
    decomposed.summary.trend_window = 5;
    decomposed.plot.trend = [1, 2, 3, 4, 5, 6];
    decomposed.plot.seasonal = [0, 0, 0, 0, 0, 0];
    decomposed.plot.remainder = [0, 1, -1, 1, -1, 0];
    const fetchMock = vi.fn(async () => respond(decomposed));
    vi.stubGlobal("fetch", fetchMock);
    renderWithData();
    await screen.findByTestId("series-dataset");
    await user.selectOptions(screen.getByLabelText(/^Column/), "price");
    await user.selectOptions(screen.getByLabelText(/^Transform/), "log_return");
    await user.selectOptions(screen.getByLabelText(/^Annualise/), "252");
    await user.type(screen.getByLabelText(/^Rolling window/), "1");
    expect(screen.getByRole("alert")).toHaveTextContent("whole number from 2 to 1,000");
    expect(screen.getByRole("button", { name: "Analyse" })).toBeDisabled();
    await user.clear(screen.getByLabelText(/^Rolling window/));
    await user.type(screen.getByLabelText(/^Seasonal period/), "2");
    await user.click(screen.getByLabelText(/^Robust STL/));
    await user.click(screen.getByRole("button", { name: "Analyse" }));
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({
      transform: "log_return",
      annualise: 252,
      period: 2,
      stl_robust: true,
      window: null,
    });
    expect(await screen.findByTestId("series-stl")).toBeInTheDocument();

    // Back to no transform: annualise is hidden and not sent.
    fetchMock.mockClear();
    await user.selectOptions(screen.getByLabelText(/^Transform/), "none");
    await user.click(screen.getByRole("button", { name: "Analyse" }));
    const [, again] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(again.body)).annualise).toBeNull();
  });
});
