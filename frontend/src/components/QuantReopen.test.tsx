/**
 * Every Quant page reopens its saved runs, keeps the settings while the user visits the dataset
 * page to choose the file again, and treats two files of one name as different.
 */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentType, useState } from "react";
import { vi } from "vitest";

import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { BacktestLab } from "./BacktestLab";
import { CorrelationCoverageLab, CorrelationLab } from "./CorrelationLab";
import { ExploreLab } from "./ExploreLab";
import { ForecastCoverageLab, ForecastLab } from "./ForecastLab";
import { OutOfSampleLab } from "./OutOfSampleLab";
import { OverfitLab } from "./OverfitLab";
import { QuantLab } from "./QuantLab";
import { RegressionCoverageLab, RegressionLab } from "./RegressionLab";
import { SeriesLab } from "./SeriesLab";

vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

const SHA = "a".repeat(64);
const DATASET: ChosenDataset = {
  label: "prices.csv",
  sha256: SHA,
  source: { kind: "upload", file: new File(["x"], "prices.csv") },
  options: { delimiter: "comma", missing_markers: ["NA"], column_types: [] },
  columns: ["day", "price", "GDP, US$"],
};

function record(model_id: string, inputs: object, steps = 0) {
  return {
    run_id: "0123456789abcdef",
    model_id,
    model_version: "1.0.0",
    created_at: "2026-12-01T10:00:00+00:00",
    input_hash: "a".repeat(64),
    inputs: {
      dataset: { sha256: SHA, byte_size: 10 },
      options: { delimiter: "comma", missing_markers: ["NA"], column_types: [] },
      recipe: { sha256: "c".repeat(64), steps },
      ...inputs,
    },
    summary: { source: "upload", sample_id: null },
    environment: {},
    record_version: 2,
    output_digest: "b".repeat(64),
    replay_of: null,
    lab: "quant",
    headline: "h",
  };
}

/** The Lab, a stand-in for the dataset page (which unmounts it), and a way back. */
function Pages({ Lab, dataset }: { Lab: ComponentType; dataset: ChosenDataset }) {
  const [page, setPage] = useState<"lab" | "datasets">("lab");
  const { setDataset } = useQuantData();
  return page === "lab" ? (
    <>
      <button onClick={() => setPage("datasets")}>to the dataset page</button>
      <Lab />
    </>
  ) : (
    <button
      onClick={() => {
        setDataset(dataset);
        window.history.pushState({}, "", "/quant/lab");
        setPage("lab");
      }}
    >
      choose and return
    </button>
  );
}

/** The server: `run` is the saved run, `profile` what profiling a dataset answers. */
function mockRun(run: object, profile: object = {}) {
  const asked: { profile?: unknown } = {};
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const profiling = url.endsWith("/datasets/profile");
      if (profiling) asked.profile = JSON.parse(String(init?.body));
      const body = profiling ? profile : /\/experiments\/[^/?]+$/.test(url) ? run : [];
      return Promise.resolve(
        new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
      );
    }),
  );
  return asked;
}

async function reopenThenChoose(
  Lab: ComponentType,
  run: ReturnType<typeof record>,
  noteId: string,
  dataset = DATASET,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        new Response(JSON.stringify(/\/experiments\/[^/?]+$/.test(url) ? run : []), {
          headers: { "Content-Type": "application/json" },
        }),
      ),
    ),
  );
  window.history.pushState({}, "", `/quant/lab?run=${run.run_id}`);
  render(
    <QuantDataProvider>
      <Pages Lab={Lab} dataset={dataset} />
    </QuantDataProvider>,
  );
  expect(await screen.findByTestId(noteId)).toHaveTextContent("Loaded the inputs of run 01234567");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "to the dataset page" }));
  await user.click(screen.getByRole("button", { name: "choose and return" }));
  return screen.findByTestId(noteId);
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

/** The columns ticked in the page's list. */
const ticked = () =>
  within(screen.getByRole("group", { name: /^Columns to/ }))
    .queryAllByRole("checkbox", { checked: true })
    .map((c) => c.closest("label")?.textContent);

describe("reopening a saved run", () => {
  it("fills Explore", async () => {
    const note = await reopenThenChoose(
      ExploreLab,
      record("quant.data.explore", { columns: [1, 2], time_column: 0 }),
      "explore-reopened",
    );
    expect(note).toHaveTextContent("its columns are filled in");
    expect(ticked()).toEqual(["price", "GDP, US$"]);
    expect(screen.getByLabelText(/Date column/)).toHaveValue("day");
  });

  it("fills Correlation", async () => {
    await reopenThenChoose(
      CorrelationLab,
      record("quant.stats.correlation", { columns: [1, 2], confidence: 0.99 }),
      "correlation-reopened",
    );
    expect(ticked()).toEqual(["price", "GDP, US$"]);
    expect(screen.getAllByLabelText("Confidence level")[0]).toHaveValue("0.99");
  });

  it("fills Regression", async () => {
    await reopenThenChoose(
      RegressionLab,
      record("quant.stats.ols", {
        response: 2,
        predictors: [1],
        intercept: false,
        confidence: 0.9,
        robust: ["HC0", "HC2"],
        time_column: 0,
      }),
      "regression-reopened",
    );
    expect(screen.getByLabelText(/^Response/)).toHaveValue("GDP, US$");
    expect(screen.getByRole("checkbox", { name: "price" })).toBeChecked();
    expect(screen.getByLabelText(/Fit an intercept/)).not.toBeChecked();
    expect(screen.getByLabelText("HC0")).toBeChecked();
    expect(screen.getByLabelText(/HC3/)).not.toBeChecked();
    expect(screen.getAllByLabelText("Confidence level")[0]).toHaveValue("0.9");
  });

  it("fills Series", async () => {
    await reopenThenChoose(
      SeriesLab,
      record("quant.series.analyse", {
        column: 1,
        time_column: null,
        transform: "log_return",
        window: 30,
        annualise: 252,
        lags: null,
        period: 12,
        stl_robust: true,
        deterministic: "ct",
      }),
      "series-reopened",
    );
    expect(screen.getByLabelText(/^Column/)).toHaveValue("price");
    expect(screen.getByLabelText(/Date column/)).toHaveValue("");
    expect(screen.getByLabelText("Transform")).toHaveValue("log_return");
    expect(screen.getByLabelText(/Rolling window/)).toHaveValue("30");
    expect(screen.getByLabelText(/Annualise/)).toHaveValue("252");
    expect(screen.getByLabelText(/^Lags|lags/)).toHaveValue("");
  });

  it("fills Forecast", async () => {
    await reopenThenChoose(
      ForecastLab,
      record("quant.series.forecast", {
        column: 1,
        time_column: 0,
        log: true,
        horizon: 7,
        period: null,
        methods: ["naive"],
        ar_order: 3,
        origins: 15,
        initial: 40,
      }),
      "forecast-reopened",
    );
    expect(screen.getByLabelText(/^Column/)).toHaveValue("price");
    expect(screen.getByLabelText(/Forecast the log/)).toBeChecked();
    expect(screen.getByLabelText(/^Horizon/)).toHaveValue("7");
    expect(screen.getByLabelText(/AR order/)).toHaveValue("3");
  });

  it("keeps the settings of Backtest, Out-of-sample and Overfitting", async () => {
    const common = {
      direction: "long_short",
      cost_bps: 25,
      periods_per_year: 252,
      column: 1,
      time_column: 0,
      seed: 7,
    };
    const grid = { kind: "momentum", lookback: [3, 9] };
    const cases: [ComponentType, ReturnType<typeof record>, string][] = [
      [
        BacktestLab,
        record("quant.backtest.run", { ...common, strategy: { kind: "momentum", lookback: 33 } }),
        "backtest-reopened",
      ],
      [
        OutOfSampleLab,
        record("quant.backtest.walk_forward", {
          ...common,
          grid,
          split: { kind: "holdout", train_share: 0.6 },
          bootstrap_reps: 500,
          block: null,
        }),
        "oos-reopened",
      ],
      [
        OverfitLab,
        record("quant.backtest.overfit", { ...common, grid, train_share: 0.6, null_reps: 150 }),
        "overfit-reopened",
      ],
    ];
    for (const [Lab, run, id] of cases) {
      await reopenThenChoose(Lab, run, id);
      expect(screen.getByLabelText(/Price column/)).toHaveValue("price");
      expect(screen.getByLabelText(/Date column/)).toHaveValue("day");
      expect(screen.getByLabelText(/[Cc]ost/)).toHaveValue("25");
      cleanup();
    }
  });

  it("keeps what the user changed since, on top of the run's own settings", async () => {
    const run = record("quant.backtest.run", {
      direction: "long_short",
      cost_bps: 25,
      periods_per_year: 252,
      column: 1,
      time_column: 0,
      strategy: { kind: "momentum", lookback: 33 },
    });
    mockRun(run);
    window.history.pushState({}, "", `/quant/lab?run=${run.run_id}`);
    render(
      <QuantDataProvider>
        <Pages Lab={BacktestLab} dataset={DATASET} />
      </QuantDataProvider>,
    );
    await screen.findByTestId("backtest-reopened");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "to the dataset page" }));
    await user.click(screen.getByRole("button", { name: "choose and return" }));
    await screen.findByTestId("backtest-reopened");
    const cost = () => screen.getByLabelText(/[Cc]ost/);
    await user.clear(cost());
    await user.type(cost(), "40");
    for (const visit of ["first", "second"]) {
      await user.click(screen.getByRole("button", { name: "to the dataset page" }));
      await user.click(screen.getByRole("button", { name: "choose and return" }));
      await screen.findByTestId("backtest-reopened");
      expect(cost(), visit).toHaveValue("40");
      // Not changed by the user, so these still come from the run and the chosen file.
      expect(screen.getByLabelText(/[Ll]ookback/), visit).toHaveValue("33");
      expect(screen.getByLabelText(/Price column/), visit).toHaveValue("price");
    }
  });

  describe("on the page itself", () => {
    const inputs = {
      direction: "long_short",
      cost_bps: 25,
      periods_per_year: 252,
      column: 1,
      time_column: 0,
      strategy: { kind: "momentum", lookback: 33 },
    };
    const run = record("quant.backtest.run", inputs);
    const profile = (sha256: string, value: string) => ({
      dataset: { sha256 },
      columns: [
        { name: "day", type: "date", numeric: null },
        { name: value, type: "numeric", numeric: { min: 1 } },
      ],
    });
    const cost = () => screen.getByLabelText(/[Cc]ost/);
    const open = () => {
      window.history.pushState({}, "", `/quant/lab?run=${run.run_id}`);
      render(
        <QuantDataProvider>
          <Pages Lab={BacktestLab} dataset={DATASET} />
        </QuantDataProvider>,
      );
      return screen.findByTestId("backtest-reopened");
    };
    const upload = (user: ReturnType<typeof userEvent.setup>, name: string) =>
      user.upload(screen.getByLabelText("Use my own CSV file"), new File(["a,b"], name));

    it("keeps an edit, and fills in the run's columns, not those of a wrong file", async () => {
      const user = userEvent.setup();
      const answer = profile("9".repeat(64), "price of another");
      mockRun(run, answer);
      await open();
      await upload(user, "wrong.csv");
      await screen.findByTestId("backtest-dataset");
      expect(screen.getByLabelText(/Price column/)).toHaveValue(""); // the run's settings stay
      await upload(user, "wrong too.csv");
      await waitFor(() =>
        expect(screen.getByLabelText(/Price column/)).toHaveValue("price of another"),
      );
      await user.clear(cost());
      await user.type(cost(), "40");

      Object.assign(answer, profile(SHA, "price"));
      await upload(user, "prices.csv");
      await waitFor(() => expect(screen.getByLabelText(/Price column/)).toHaveValue("price"));
      expect(screen.getByLabelText(/Date column/)).toHaveValue("day");
      expect(cost()).toHaveValue("40");
      expect(screen.getByTestId("dataset-picked")).toHaveTextContent(
        "This is the data the saved run used, so its columns are filled in.",
      );
      // And again after a visit to another page, when two parts of the page fill the form in.
      await user.click(screen.getByRole("button", { name: "to the dataset page" }));
      window.history.pushState({}, "", "/quant/lab");
      await user.click(screen.getByRole("button", { name: "choose and return" }));
      await screen.findByTestId("backtest-reopened");
      expect(cost()).toHaveValue("40");
    });

    it("reads a file that isn't the run's in its own way", async () => {
      const user = userEvent.setup();
      const asked = mockRun(
        { ...run, inputs: { ...run.inputs, options: { delimiter: "tab", missing_markers: [] } } },
        profile("9".repeat(64), "price"),
      );
      await open();
      await upload(user, "other.csv");
      expect(await screen.findByTestId("backtest-dataset")).toHaveTextContent("other.csv");
      expect(asked.profile).toMatchObject({ options: {} });
      expect((asked.profile as { options: object }).options).not.toHaveProperty("delimiter");
    });
  });

  it("loads the built-in sample a run used, so there is nothing to choose", async () => {
    const run = record("quant.data.explore", { columns: [1, 2], time_column: 0 });
    const onSample = { ...run, summary: { source: "sample", sample_id: "lab_measurements" } };
    const asked = mockRun(onSample, {
      dataset: { sha256: SHA },
      columns: DATASET.columns.map((name) => ({ name })),
    });
    window.history.pushState({}, "", `/quant/lab?run=${run.run_id}`);
    render(
      <QuantDataProvider>
        <ExploreLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("explore-reopened")).toHaveTextContent(
      "The sample it used is loaded, and its columns are filled in.",
    );
    for (const name of ["price", "GDP, US$"])
      expect(screen.getByRole("checkbox", { name })).toBeChecked();
    expect(screen.queryByRole("button", { name: "Use the sample" })).not.toBeInTheDocument();
    // Read with the run's own settings, and not saved as a run of its own.
    expect(asked.profile).toMatchObject({
      source: { kind: "sample", sample_id: "lab_measurements" },
      options: run.inputs.options,
      save_experiment: false,
    });
  });

  it("fills the coverage simulations", async () => {
    const seeds = { n: 44, replications: 300, seed: 9 };
    const cases: [ComponentType, string, object, string][] = [
      [
        CorrelationCoverageLab,
        "quant.stats.correlation.coverage",
        { ...seeds, rho: -0.4, confidence: 0.9, scenario: "t3" },
        "correlation-coverage-reopened",
      ],
      [
        RegressionCoverageLab,
        "quant.stats.ols.coverage",
        { ...seeds, confidence: 0.9, scenario: "equal" },
        "regression-coverage-reopened",
      ],
      [
        ForecastCoverageLab,
        "quant.series.forecast.coverage",
        { ...seeds, scenario: "ar1", horizon: 4, level: 0.8 },
        "forecast-coverage-reopened",
      ],
    ];
    for (const [Lab, model, inputs, id] of cases) {
      await reopenThenChoose(Lab, record(model, inputs), id);
      expect(screen.getByDisplayValue("44")).toBeInTheDocument();
      expect(screen.getByDisplayValue("300")).toBeInTheDocument();
      expect(screen.getByLabelText("Seed")).toHaveValue(9);
      cleanup();
    }
  });

  it("does not guess columns for another file or a cleaned table", async () => {
    const inputs = { columns: [1, 2], time_column: 0 };
    let note = await reopenThenChoose(
      ExploreLab,
      record("quant.data.explore", inputs),
      "explore-reopened",
      { ...DATASET, sha256: "9".repeat(64) },
    );
    expect(note).toHaveTextContent("only positions (column 2, column 3, date column 1)");
    expect(note).toHaveTextContent("To repeat this run: choose the same file; choose its columns.");
    expect(ticked()).toEqual([]);
    cleanup();
    note = await reopenThenChoose(
      ExploreLab,
      record("quant.data.explore", inputs, 2),
      "explore-reopened",
    );
    expect(note).toHaveTextContent("the same 2-step cleaning recipe");
    expect(ticked()).toEqual([]);
  });

  it("does not fill columns when the file was read with other settings", async () => {
    const run = record("quant.data.explore", { columns: [1], time_column: null });
    run.inputs.options.missing_markers = ["-999"];
    const note = await reopenThenChoose(ExploreLab, run, "explore-reopened");
    // With NA instead of -999 as the marker, every -999 would count as data.
    expect(note).toHaveTextContent(
      "profile it with the saved settings (delimiter comma, missing-value markers -999)",
    );
    expect(note).not.toHaveTextContent("choose the same file");
    expect(ticked()).toEqual([]);
  });

  it("says why when the chosen file can no longer be read", async () => {
    const file = new File(["x"], "prices.csv");
    file.arrayBuffer = () => Promise.reject(new DOMException("changed", "NotReadableError"));
    await reopenThenChoose(
      ExploreLab,
      record("quant.data.explore", { columns: [1], time_column: null }),
      "explore-reopened",
      { ...DATASET, source: { kind: "upload", file } },
    );
    await userEvent.click(screen.getByRole("button", { name: /^Explore/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/moved or changed; choose it again/);
  });

  it("opens a cleaning run on the dataset page instead of refusing it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              /\/experiments\/[^/?]+$/.test(url) ? record("quant.data.clean", {}, 3) : [],
            ),
            { headers: { "Content-Type": "application/json" } },
          ),
        ),
      ),
    );
    window.history.pushState({}, "", "/quant/datasets?run=0123456789abcdef");
    render(<QuantLab />);
    expect(await screen.findByText(/3-step cleaning recipe is not stored/)).toHaveTextContent(
      "Press Apply recipe on the Clean page.",
    );
  });
});
