import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import type { OlsCoverageResponse, OlsResponse } from "@/lib/api/client";
import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { RegressionCoverageLab, RegressionLab } from "./RegressionLab";

vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

const DATASET: ChosenDataset = {
  label: "line.csv",
  sha256: "f".repeat(64),
  source: { kind: "sample", sample_id: "lab_measurements" },
  options: { delimiter: "comma", missing_markers: ["NA"], column_types: [] },
  columns: ["x", "y", "date"],
};

const ELEVEN = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11"];

function Chosen({ columns = DATASET.columns }: { columns?: string[] }) {
  const { setDataset } = useQuantData();
  useEffect(() => setDataset({ ...DATASET, columns }), [setDataset, columns]);
  return null;
}

/**
 * The hand-checked regression of the backend tests: x = 1..5, y = 2, 4, 5, 4, 5.
 * Sxx = 10, Sxy = 6, so slope 0.6 and intercept 4 − 0.6·3 = 2.2; RSS = 2.4 and TSS = 6, so
 * R² = 0.6, adjusted 1 − 0.4·4/3 = 0.466667 and s = √(2.4/3) = 0.894427. SE(slope) = s/√10 =
 * 0.282843 and the 95% interval is 0.6 ± 3.182446·0.282843 (t on 3 df), by hand.
 */
const RESULT: OlsResponse = {
  model: { id: "quant.stats.ols", version: "1.0.0", name: "Least squares", description: "" },
  dataset: {
    source: "sample",
    sample_id: "lab_measurements",
    sha256: "ab",
    byte_size: 1,
    had_bom: false,
  },
  options: DATASET.options,
  recipe_sha256: "cd".repeat(32),
  recipe_steps: 0,
  n_rows: 5,
  confidence: 0.95,
  response: { index: 1, name: "y" },
  predictors: [{ index: 0, name: "x" }],
  intercept: true,
  robust: ["HC3"],
  coefficients: [
    {
      name: "(intercept)",
      estimate: 2.2,
      se: 0.938083,
      t: 2.345208,
      p_value: 0.100743,
      interval_low: -0.785399,
      interval_high: 5.1854,
      robust: [
        {
          type: "HC3",
          se: 1.1,
          t: 2,
          p_value: 0.14,
          interval_low: -1.3,
          interval_high: 5.7,
        },
      ],
    },
    {
      name: "x",
      estimate: 0.6,
      se: 0.282843,
      t: 2.12132,
      p_value: 0.124,
      interval_low: -0.300137,
      interval_high: 1.500137,
      robust: [
        {
          type: "HC3",
          se: 0.35,
          t: 1.71,
          p_value: 0.19,
          interval_low: -0.51,
          interval_high: 1.71,
        },
      ],
    },
  ],
  fit: {
    n_used: 5,
    n_dropped: 0,
    p: 2,
    df: 3,
    r2: 0.6,
    r2_kind: "centred",
    adj_r2: 0.466667,
    s: 0.894427,
    f: 4.5,
    f_df1: 1,
    f_df2: 3,
    f_p: 0.124,
    kappa: 8.5,
    perfect: false,
    constant_predictor: false,
    leverage_ones: 0,
  },
  notes: ["Only 5 rows: every interval is wide."],
  residual_plot: {
    k: 1,
    cap: 5000,
    source_rows: [2, 3, 4, 5, 6],
    fitted: [2.8, 3.4, 4, 4.6, 5.2],
    residuals: [-0.8, 0.6, 1, -0.6, -0.2],
    x: [1, 2, 3, 4, 5],
    y: [2, 4, 5, 4, 5],
  },
  qq: { theoretical: [-1, 0, 1], standardised: [-1, 0, 1], left_out: 0 } as OlsResponse["qq"],
  cooks: [{ row: 4, distance: 0.6, leverage: 0.2 }],
  high_leverage: 0,
  tests: [
    {
      id: "breusch_pagan",
      name: "Breusch-Pagan (Koenker)",
      statistic: 0.5,
      df: 1,
      p_value: 0.48,
      note: null,
    },
    { id: "jarque_bera", name: "Jarque-Bera", statistic: 0.4, df: 2, p_value: 0.82, note: null },
  ],
  durbin_watson: null,
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as OlsResponse["metadata"],
};

const COVERAGE: OlsCoverageResponse = {
  first_intervals: [
    { method: "classical", truth: 2, low: [1, 2.25], high: [3, 2.5], contains: [true, false] },
  ],
  model: { id: "quant.stats.ols.coverage", version: "1.0.0", name: "Coverage", description: "" },
  n: 30,
  replications: 1000,
  confidence: 0.95,
  scenario: "unequal",
  seed: 7,
  true_slope: 2,
  counts: [
    { method: "classical", hits: 704, coverage: 0.704 },
    { method: "HC0", hits: 851, coverage: 0.851 },
    { method: "HC1", hits: 862, coverage: 0.862 },
    { method: "HC2", hits: 874, coverage: 0.874 },
    { method: "HC3", hits: 896, coverage: 0.896 },
  ],
  nominal_band_low: 0.9373,
  nominal_band_high: 0.9618,
  max_leverage: 0.4,
  x_min: 0.3,
  x_max: 4.1,
  slope_mean: 2.0,
  slope_sd: 0.3,
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as OlsCoverageResponse["metadata"],
};

function respond(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => vi.unstubAllGlobals());

function renderWithData(columns?: string[]) {
  return render(
    <QuantDataProvider>
      <Chosen columns={columns} />
      <RegressionLab />
    </QuantDataProvider>,
  );
}

describe("RegressionLab", () => {
  it("asks for a dataset first", async () => {
    render(
      <QuantDataProvider>
        <RegressionLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("regression-needs-profile")).toBeInTheDocument();
  });

  it("sends the choices and shows the coefficients, the fit and the diagnostics", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(RESULT));
    vi.stubGlobal("fetch", fetchMock);
    renderWithData();
    expect(await screen.findByTestId("regression-dataset")).toHaveTextContent("line.csv");
    await user.selectOptions(screen.getByLabelText(/^Response/), "y");
    await user.click(screen.getByRole("checkbox", { name: "x" }));
    await user.click(screen.getByLabelText("HC1"));
    await user.selectOptions(screen.getByLabelText(/^Date column/), "date");
    await user.click(screen.getByRole("button", { name: "Fit" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/stats\/ols$/);
    expect(JSON.parse(String(init.body))).toEqual({
      source: { kind: "sample", sample_id: "lab_measurements" },
      options: DATASET.options,
      recipe: { steps: [] },
      response: "y",
      predictors: ["x"],
      intercept: true,
      confidence: 0.95,
      // Kept in HC order whatever order the boxes were ticked in.
      robust: ["HC1", "HC3"],
      time_column: "date",
      save_experiment: false,
    });

    const slope = within(await screen.findByTestId("coefficients")).getByRole("row", {
      name: /^x/,
    });
    expect(slope).toHaveTextContent("0.6");
    expect(slope).toHaveTextContent("0.282843");
    expect(slope).toHaveTextContent("[-0.300137, 1.50014]");
    expect(slope).toHaveTextContent("0.35 [-0.51, 1.71]");
    expect(screen.getByTestId("r2")).toHaveTextContent("0.6 (adjusted 0.466667)");
    expect(screen.getByTestId("fit-summary")).toHaveTextContent("F = 4.5, p = 0.124");
    expect(screen.getByTestId("regression-notes")).toHaveTextContent("Only 5 rows");
    expect(screen.getByTestId("meaning")).toHaveTextContent("not causation");
    expect(screen.getByRole("img", { name: "y against x, with the best fit line" })).toBeVisible();
    expect(within(screen.getByTestId("cooks-table")).getByText("4")).toBeInTheDocument();
    expect(screen.getByTestId("tests-table")).toHaveTextContent("Breusch-Pagan (Koenker)");
    expect(screen.queryByTestId("durbin-watson")).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "x" }));
    expect(screen.getByRole("status")).toHaveTextContent("fit again");
  });

  it("shows a p-value below the floor as a bound and a perfect fit without a t", async () => {
    const user = userEvent.setup();
    const perfect = structuredClone(RESULT);
    perfect.coefficients[1]!.p_value = 0;
    perfect.coefficients[1]!.p_below = 1e-300;
    perfect.coefficients[0]!.t = null;
    perfect.coefficients[0]!.p_value = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond(perfect)),
    );
    renderWithData();
    await screen.findByTestId("regression-dataset");
    await user.selectOptions(screen.getByLabelText(/^Response/), "y");
    await user.click(screen.getByRole("checkbox", { name: "x" }));
    await user.click(screen.getByRole("button", { name: "Fit" }));
    const table = await screen.findByTestId("coefficients");
    expect(within(table).getByRole("row", { name: /^x/ })).toHaveTextContent("< 1e-300");
    expect(within(table).getByRole("row", { name: /^\(intercept\)/ })).toHaveTextContent("—");
  });

  it("states Durbin-Watson's reading and the rows it left out", async () => {
    const user = userEvent.setup();
    const ordered = structuredClone(RESULT);
    ordered.durbin_watson = {
      statistic: 2.4,
      rows_left_out: 2,
      time_column: { index: 2, name: "day" },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond(ordered)),
    );
    renderWithData();
    await screen.findByTestId("regression-dataset");
    await user.selectOptions(screen.getByLabelText(/^Response/), "y");
    await user.click(screen.getByRole("checkbox", { name: "x" }));
    await user.click(screen.getByRole("button", { name: "Fit" }));
    expect(await screen.findByTestId("durbin-watson")).toHaveTextContent("2.4");
    const row = within(screen.getByTestId("tests-table")).getByRole("row", { name: /Durbin/ });
    expect(row).toHaveTextContent("near 4, they alternate");
    expect(row).toHaveTextContent("2 row(s) without a valid date are left out");
  });

  it("refuses a missing response or eleven predictors before sending", async () => {
    const user = userEvent.setup();
    renderWithData([...ELEVEN, "y"]);
    await screen.findByTestId("regression-dataset");
    await user.click(screen.getByRole("checkbox", { name: "c1" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose the response column.");
    await user.selectOptions(screen.getByLabelText(/^Response/), "y");
    for (const name of ELEVEN.slice(1)) await user.click(screen.getByRole("checkbox", { name }));
    expect(screen.getByRole("alert")).toHaveTextContent("At most 10 predictors: remove 1.");
    expect(screen.getByRole("button", { name: "Fit" })).toBeDisabled();
  });

  it("sends the simulation settings and shows every method's count against the band", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(COVERAGE));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QuantDataProvider>
        <RegressionCoverageLab />
      </QuantDataProvider>,
    );
    await user.clear(screen.getByLabelText(/^Samples/));
    await user.type(screen.getByLabelText(/^Samples/), "1000");
    await user.clear(screen.getByLabelText(/^Seed/));
    await user.type(screen.getByLabelText(/^Seed/), "7");
    await user.click(screen.getByRole("button", { name: "Run coverage simulation" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/stats\/ols\/coverage$/);
    expect(JSON.parse(String(init.body))).toEqual({
      n: 30,
      replications: 1000,
      confidence: 0.95,
      scenario: "unequal",
      seed: 7,
      save_experiment: false,
    });
    const table = await screen.findByTestId("ols-coverage-table");
    expect(within(table).getByRole("row", { name: /classical/ })).toHaveTextContent(
      "704 of 1,00070.4%",
    );
    expect(within(table).getByRole("row", { name: /HC3/ })).toHaveTextContent("89.6%");
    expect(screen.getByTestId("ols-band")).toHaveTextContent("between 93.7% and 96.2%");

    await user.type(screen.getByLabelText(/^Seed/), "1");
    expect(screen.getByRole("status")).toHaveTextContent("run it again");
  });
});
