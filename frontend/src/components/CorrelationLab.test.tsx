import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import type { CorrelationResponse, CoverageResponse } from "@/lib/api/client";
import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { CorrelationCoverageLab, CorrelationLab } from "./CorrelationLab";

vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, layout }: { title: string; layout?: { xaxis?: { type?: string } } }) => (
    <div role="img" aria-label={title} data-xaxis={layout?.xaxis?.type ?? "guessed"} />
  ),
}));

const DATASET: ChosenDataset = {
  label: "pairs.csv",
  sha256: "f".repeat(64),
  source: { kind: "sample", sample_id: "lab_measurements" },
  options: { delimiter: "comma", missing_markers: ["NA"], column_types: [] },
  columns: ["x_col", "y_col"],
};

function Chosen() {
  const { setDataset } = useQuantData();
  useEffect(() => setDataset(DATASET), [setDataset]);
  return null;
}

/**
 * The backend API test's hand-checked case (n = 4): r = 0.9 from
 * Sxy = 9, Sxx = Syy = 10; r_s = 0.8. With n − 2 = 2 degrees of freedom the t-test p-value is
 * exactly 1 − |r| = 0.1; Spearman's exact p is 8/24 (Σd² ≤ 2 or ≥ 18 in 8 of the 24 orderings).
 * Intervals: tanh(atanh r ± 1.959964·√v) with v = 1 (Pearson) and 1 + r_s²/2 (Spearman), by hand.
 */
const RESULT: CorrelationResponse = {
  model: { id: "quant.stats.correlation", version: "1.0.0", name: "Correlation", description: "" },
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
  n_rows: 4,
  confidence: 0.95,
  columns: [
    { index: 0, name: "x_col", valid_count: 4 },
    { index: 1, name: "y_col", valid_count: 4 },
  ],
  pairs: [
    {
      a: 0,
      b: 1,
      n: 4,
      pearson: {
        value: 0.9,
        clipped: false,
        p_value: 0.1,
        p_label: "exact_if_bivariate_normal",
        interval_low: -0.452424,
        interval_high: 0.997913,
        interval_label: "approximate",
        notes: [],
      },
      spearman: {
        value: 0.8,
        clipped: false,
        p_value: 1 / 3,
        p_label: "exact_permutation",
        interval_low: -0.818816,
        interval_high: 0.997543,
        interval_label: "approximate",
        notes: ["Only 4 rows: intervals are wide."],
      },
    },
  ],
  many_tests_note: "1 pair tested.",
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as CorrelationResponse["metadata"],
};

const count = (coverage: number, hits: number) => ({
  coverage,
  hits,
  mean_estimate: 0.5,
  sd_estimate: 0.1,
  target: 0.5,
  nominal_band_low: 0.9373,
  nominal_band_high: 0.9618,
});

const COVERAGE: CoverageResponse = {
  first_intervals: [
    { method: "pearson", truth: 0.5, low: [-0.5, 0.75], high: [1.5, 1.0], contains: [true, false] },
  ],
  model: {
    id: "quant.stats.correlation.coverage",
    version: "1.0.0",
    name: "Coverage",
    description: "",
  },
  rho: 0.5,
  n: 20,
  replications: 1000,
  confidence: 0.95,
  scenario: "t3",
  seed: 7,
  pearson: count(0.874, 874),
  spearman: null,
  exact_pearson_coverage: 0.9512,
  perfect_spearman: 0,
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as CoverageResponse["metadata"],
};

function respond(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("CorrelationLab", () => {
  it("asks for a dataset first", async () => {
    render(
      <QuantDataProvider>
        <CorrelationLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("correlation-needs-profile")).toBeInTheDocument();
  });

  it("sends the choices and shows coefficients, p-values, intervals and notes", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(RESULT));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QuantDataProvider>
        <Chosen />
        <CorrelationLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("correlation-dataset")).toHaveTextContent("pairs.csv");
    await user.click(screen.getByRole("checkbox", { name: "x_col" }));
    await user.click(screen.getByRole("checkbox", { name: "y_col" }));
    await user.selectOptions(screen.getAllByLabelText("Confidence level")[0]!, "0.99");
    await user.click(screen.getByRole("button", { name: "Compute correlations" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/stats\/correlation$/);
    expect(JSON.parse(String(init.body))).toEqual({
      source: { kind: "sample", sample_id: "lab_measurements" },
      options: DATASET.options,
      recipe: { steps: [] },
      columns: ["x_col", "y_col"],
      confidence: 0.99,
      save_experiment: false,
    });

    // Column names are categories: 2019 or 2030 must not become positions on a number line.
    expect(await screen.findByRole("img", { name: /for every pair of columns/ })).toHaveAttribute(
      "data-xaxis",
      "category",
    );
    const row = within(await screen.findByTestId("correlation-pairs")).getByRole("row", {
      name: /x_col and y_col/,
    });
    expect(row).toHaveTextContent("0.9");
    expect(row).toHaveTextContent("[-0.452424, 0.997913]");
    expect(row).toHaveTextContent("0.1");
    expect(row).toHaveTextContent("0.333333 (exact)");
    expect(screen.getByTestId("many-tests")).toHaveTextContent("1 pair tested.");
    expect(screen.getByTestId("pair-notes")).toHaveTextContent(
      "x_col and y_col: Only 4 rows: intervals are wide.",
    );
    expect(screen.getByRole("img", { name: /Pearson r for every pair/ })).toBeInTheDocument();
    await user.click(screen.getByLabelText(/Spearman r_s \(ranks\)/));
    expect(screen.getByRole("img", { name: /Spearman r_s for every pair/ })).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "x_col" }));
    expect(screen.getByRole("status")).toHaveTextContent("compute again");
    // A stale result's scatter would come from other rows than its coefficients.
    expect(screen.getByRole("button", { name: "Show scatter" })).toBeDisabled();
  });

  it("shows a p-value below the floor as a bound", async () => {
    const user = userEvent.setup();
    const tiny = structuredClone(RESULT);
    tiny.pairs[0]!.pearson.p_value = 0;
    tiny.pairs[0]!.pearson.p_below = 1e-300;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond(tiny)),
    );
    render(
      <QuantDataProvider>
        <Chosen />
        <CorrelationLab />
      </QuantDataProvider>,
    );
    await screen.findByTestId("correlation-dataset");
    await user.click(screen.getByRole("button", { name: "Compute correlations" }));
    expect(await screen.findByTestId("correlation-pairs")).toHaveTextContent("< 1e-300");
  });

  it("refuses a single column before sending", async () => {
    const user = userEvent.setup();
    render(
      <QuantDataProvider>
        <Chosen />
        <CorrelationLab />
      </QuantDataProvider>,
    );
    await screen.findByTestId("correlation-dataset");
    await user.click(screen.getByRole("checkbox", { name: "x_col" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose 2 to 8 columns");
    expect(screen.getByRole("button", { name: "Compute correlations" })).toBeDisabled();
  });

  it("sends the simulation settings and shows counts, the exact coverage and the heavy-tails lesson", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => respond(COVERAGE));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QuantDataProvider>
        <CorrelationCoverageLab />
      </QuantDataProvider>,
    );
    await user.clear(screen.getByLabelText(/^Samples/));
    await user.type(screen.getByLabelText(/^Samples/), "1000");
    await user.clear(screen.getByLabelText(/^Seed/));
    await user.type(screen.getByLabelText(/^Seed/), "7");
    await user.selectOptions(screen.getByLabelText(/^Data/), "t3");
    await user.click(screen.getByRole("button", { name: "Run coverage simulation" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/stats\/correlation\/coverage$/);
    expect(JSON.parse(String(init.body))).toEqual({
      rho: 0.5,
      n: 20,
      replications: 1000,
      confidence: 0.95,
      scenario: "t3",
      seed: 7,
      save_experiment: false,
    });
    const table = await screen.findByTestId("coverage-table");
    expect(table).toHaveTextContent("874 of 1,000");
    expect(table).toHaveTextContent("87.4%");
    expect(table).toHaveTextContent("93.7% to 96.2%");
    expect(within(table).queryByText(/Spearman/)).not.toBeInTheDocument();
    expect(screen.getByTestId("exact-coverage")).toHaveTextContent("95.1%");
    expect(screen.getByTestId("heavy-tails")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Seed/), "1");
    expect(screen.getByRole("status")).toHaveTextContent("run it again");
  });
});
