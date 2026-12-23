import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import type { ExploreResponse } from "@/lib/api/client";
import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { ExploreLab, scatterMatrixFigure } from "./ExploreLab";

vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

const DATASET: ChosenDataset = {
  label: "series.csv",
  sha256: "f".repeat(64),
  source: { kind: "sample", sample_id: "lab_measurements" },
  options: { delimiter: "comma", missing_markers: ["NA"], column_types: [] },
  columns: ["zz_day", "alpha_col", "beta_col"],
};

const NINE = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];

function Chosen({ columns = DATASET.columns }: { columns?: string[] }) {
  const { setDataset } = useQuantData();
  useEffect(() => setDataset({ ...DATASET, columns }), [setDataset, columns]);
  return null;
}

const summary = (mean: number) => ({
  count: 4,
  mean,
  std: 1,
  min: 1,
  q1: 1,
  median: 2,
  q3: 3,
  max: 4,
  histogram: { edges: [1, 4], counts: [4] },
});

/** The hand-checked case of the backend's API test, in time order (values by hand). */
const RESULT: ExploreResponse = {
  model: { id: "quant.data.explore", version: "1.0.0", name: "Exploration", description: "" },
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
  columns: [
    {
      index: 1,
      name: "alpha_col",
      summary: summary(3),
      lag1: 0.25,
      lag1_pairs: 3,
      lag1_order: "time",
    },
    {
      index: 2,
      name: "beta_col",
      summary: summary(32.5),
      lag1: 2 / 21,
      lag1_pairs: 1,
      lag1_order: "time",
    },
  ],
  scatter: {
    n_complete: 4,
    k: 1,
    cap: 5000,
    source_rows: [1, 2, 4, 5],
    values: [
      [3, 1, 5, 4],
      [30, 10, 50, 40],
    ],
    pair_counts: [{ a: 0, b: 1, complete: 4 }],
  },
  time: {
    column: "zz_day",
    index: 0,
    rows_left_out: 1,
    k: 1,
    cap: 10000,
    times: [
      "2024-01-01T00:00:00",
      "2024-01-02T00:00:00",
      "2024-01-03T00:00:00",
      "2024-01-10T00:00:00",
    ],
    values: [
      [1, 2, 3, 4],
      [10, null, 30, 40],
    ],
    repeated: 0,
    median_interval_days: 1,
    gaps: [{ start: "2024-01-03T00:00:00", end: "2024-01-10T00:00:00", days: 7 }],
    gaps_total: 1,
  },
  assumptions: [],
  checks: [],
  method_note: "",
  metadata: {} as ExploreResponse["metadata"],
};

afterEach(() => vi.unstubAllGlobals());

describe("scatterMatrixFigure", () => {
  it("draws two columns as one scatter plot, since Plotly's splom cannot draw that panel alone", () => {
    const { data, layout } = scatterMatrixFigure(RESULT);
    const trace = data[0] as { type: string; x: number[]; y: number[] };
    expect(trace.type).toBe("scatter");
    expect(trace.x).toEqual([3, 1, 5, 4]);
    expect(trace.y).toEqual([30, 10, 50, 40]);
    expect(layout.xaxis?.title).toEqual({ text: "alpha_col" });
    expect(layout.yaxis?.title).toEqual({ text: "beta_col" });
  });

  it("keeps the scatter matrix for three or more columns", () => {
    const three: ExploreResponse = {
      ...RESULT,
      columns: [...RESULT.columns, { ...RESULT.columns[1]!, index: 3, name: "gamma_col" }],
      scatter: { ...RESULT.scatter, values: [...RESULT.scatter.values, [1, 2, 3, 4]] },
    };
    const trace = scatterMatrixFigure(three).data[0] as { type: string; dimensions: unknown[] };
    expect(trace.type).toBe("splom");
    expect(trace.dimensions).toHaveLength(3);
  });
});

describe("ExploreLab", () => {
  it("asks for a dataset first", async () => {
    render(
      <QuantDataProvider>
        <ExploreLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("explore-needs-profile")).toBeInTheDocument();
  });

  it("sends the choices and shows the statistics, the subset rule and the gaps", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(RESULT), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QuantDataProvider>
        <Chosen />
        <ExploreLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("explore-dataset")).toHaveTextContent("series.csv");
    await user.click(screen.getByRole("checkbox", { name: "alpha_col" }));
    await user.click(screen.getByRole("checkbox", { name: "beta_col" }));
    await user.selectOptions(screen.getByLabelText(/^Date column/), "zz_day");
    await user.click(screen.getByRole("button", { name: "Explore" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/data\/explore$/);
    expect(JSON.parse(String(init.body))).toEqual({
      source: { kind: "sample", sample_id: "lab_measurements" },
      options: DATASET.options,
      recipe: { steps: [] },
      columns: ["alpha_col", "beta_col"],
      time_column: "zz_day",
      save_experiment: false,
    });
    expect(await screen.findByTestId("explore-columns")).toHaveTextContent("0.25");
    expect(screen.getByTestId("lag1-order")).toHaveTextContent("time order (by zz_day)");
    expect(screen.getByTestId("scatter-subset")).toHaveTextContent("All 4 complete rows");
    expect(screen.getAllByTestId("time-summary")[0]).toHaveTextContent("1 gaps");
    expect(screen.getAllByTestId("gap-list")[0]!).toHaveTextContent(
      "2024-01-03T00:00:00 to 2024-01-10T00:00:00: 7 days",
    );
    expect(screen.getAllByRole("img")).toHaveLength(3);

    await user.selectOptions(screen.getByLabelText(/^Date column/), "alpha_col");
    expect(screen.getByRole("status")).toHaveTextContent("explore again");
  });

  it("refuses more than 8 columns before sending", async () => {
    const user = userEvent.setup();
    render(
      <QuantDataProvider>
        <Chosen columns={NINE} />
        <ExploreLab />
      </QuantDataProvider>,
    );
    await screen.findByTestId("explore-dataset");
    for (const name of NINE) await user.click(screen.getByRole("checkbox", { name }));
    expect(screen.getByRole("alert")).toHaveTextContent("remove 1");
    expect(screen.getByRole("button", { name: "Explore" })).toBeDisabled();
  });
});
