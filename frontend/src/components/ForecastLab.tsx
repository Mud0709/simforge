"use client";

import type { Data } from "plotly.js";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import {
  type ForecastCoverageResponse,
  type ForecastResponse,
  forecastSeries,
  runForecastCoverage,
  type SampleId,
} from "@/lib/api/client";
import { INK } from "@/lib/charts/ink";
import { formatSig } from "@/lib/format";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { guessDate, guessNumber, seasonOf } from "@/lib/quant/guess";
import { reopenedColumns } from "@/lib/quant/reopen";
import { FORECAST_LESSON, FORECAST_COVERAGE_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { AssumptionsList } from "./AssumptionsList";
import { DatasetPicker } from "./DatasetPicker";
import { Bench, BenchDetails } from "./Bench";
import { ColumnSelect, useColumns } from "./ColumnPicker";
import { ChecksTable } from "./ChecksTable";
import { CoverageChart } from "./CoverageChart";
import { Maths } from "./Maths";
import { IntervalScene } from "./animation/IntervalScene";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { ReopenedNote } from "./ReopenedNote";
import { Setting } from "./Setting";
import { SaveRun } from "./RunName";
import { useReopenedRun } from "./useReopenedRun";
import { useLesson } from "./Lesson";
import { NeedsData } from "./NeedsData";
import { parseBounded } from "./SeriesLab";
import { useStartingRun } from "./useStartingRun";
import { useLessonData } from "./useLessonData";
import { useStartingSample } from "./useStartingSample";
import { useRefusal } from "./useRefusal";

type Method = ForecastResponse["resolved"]["methods"][number];
type Scenario = ForecastCoverageResponse["scenario"];

const METHODS: [Method, string][] = [
  ["mean", "mean (the average of the past)"],
  ["naive", "naive (the last value)"],
  ["seasonal_naive", "seasonal naive (the value one season ago; needs a period)"],
  ["drift", "drift (the line from the first value to the last)"],
  ["ar", "AR(p) (a regression on the last p values)"],
];
const NAMES: Record<Method, string> = {
  mean: "mean",
  naive: "naive",
  seasonal_naive: "seasonal naive",
  drift: "drift",
  ar: "AR",
};
/** The graphs' line names: what each method does, then its name in the tables. */
const LINES: Record<Method, string> = {
  mean: "Average so far (mean)",
  naive: "Last value repeated (naive)",
  seasonal_naive: "Last season repeated (seasonal naive)",
  drift: "Straight line, first to last (drift)",
  ar: "From recent values (AR)",
};
const ROWS: Record<string, string> = {
  naive_known_sigma: "Last value repeated (naive), true σ",
  naive: "Last value repeated (naive), estimated σ",
  drift: "Straight line (drift), estimated σ",
  ar1_known_parameters: "AR(1), true parameters",
  ar1_fitted: "AR(1), fitted (plug-in)",
};

const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : formatSig(x));
const percent = (x: number) => `${(x * 100).toFixed(1)}%`;
const integer = (x: number) => x.toLocaleString("en-GB");

/**
 * Where a long series' graph opens: its last stretch, so ten forecasts are not a speck at the
 * edge of 800 values. Null for a series short enough to show whole.
 */
export function recent(data: readonly Data[], t: number, h: number) {
  const from = t - Math.max(60, 12 * h);
  if (from <= t / 4) return null;
  const seen = data.flatMap((d) => {
    const { x, y } = d as { x: number[]; y: number[] };
    return y.filter((v, i) => x[i]! >= from && Number.isFinite(v));
  });
  const [low, high] = [Math.min(...seen), Math.max(...seen)];
  const room = 0.05 * (high - low) || 1;
  return { x: [from, t + h], y: [low - room, high + room] };
}

function ForecastChart({ result, banded }: { result: ForecastResponse; banded: Method | null }) {
  const h = result.resolved.horizon;
  const data = useMemo<Data[]>(() => {
    const future = Array.from({ length: h }, (_, j) => result.resolved.t + j);
    const lines: Data[] = [];
    const f = result.forecasts.find((x) => x.method === banded);
    if (f) {
      for (const iv of [...f.intervals].sort((a, b) => b.level - a.level)) {
        const pct = Math.round(iv.level * 100);
        lines.push({
          type: "scatter",
          mode: "lines",
          name: `${LINES[f.method]}, ${pct}% interval`,
          x: [...future, ...[...future].reverse()],
          y: [...iv.upper, ...[...iv.lower].reverse()],
          fill: "toself",
          fillcolor: pct === 95 ? "rgba(37, 99, 235, 0.12)" : "rgba(37, 99, 235, 0.25)",
          line: { width: 0 },
          hoverinfo: "skip",
        } as Data);
      }
    }
    lines.push({
      type: "scatter",
      mode: "lines",
      name: result.column.name,
      x: result.plot.positions,
      y: result.plot.values,
      line: { color: INK },
    } as Data);
    for (const m of result.forecasts) {
      lines.push({
        type: "scatter",
        mode: "lines",
        name: m.point_label === "median" ? `${LINES[m.method]}, median` : LINES[m.method],
        x: future,
        y: m.point,
      } as Data);
    }
    return lines;
  }, [result, banded, h]);
  const view = useMemo(() => recent(data, result.resolved.t, h), [data, result.resolved.t, h]);
  return (
    <>
      <PlotlyChart
        title={`${result.column.name} and ${h}-step forecasts`}
        data={data}
        layout={{
          xaxis: {
            title: { text: "Position in the series (forecasts after the last value)" },
            range: view?.x,
          },
          yaxis: { title: { text: result.column.name }, range: view?.y },
        }}
      />
      {view && (
        <p className="note">
          Opens on the end of the series, where the forecasts are. Double-click the graph to see it
          all.
        </p>
      )}
    </>
  );
}

function StepChart({ result }: { result: ForecastResponse }) {
  const ev = result.evaluation;
  if (!ev) return null;
  const steps = Array.from({ length: result.resolved.horizon }, (_, j) => j + 1);
  return (
    <PlotlyChart
      title="Error against steps ahead (MAE at each step, over the origins)"
      data={ev.scores.map(
        (s) =>
          ({
            type: "scatter",
            mode: "lines+markers",
            name: LINES[s.method],
            x: steps,
            y: s.step_mae,
          }) as Data,
      )}
      layout={{
        xaxis: { title: { text: "Steps ahead" }, dtick: 1 },
        yaxis: { title: { text: "Mean absolute error" }, rangemode: "tozero" },
      }}
    />
  );
}

function Accuracy({ result }: { result: ForecastResponse }) {
  const ev = result.evaluation;
  if (!ev) {
    return (
      <p className="note" data-testid="forecast-no-evaluation">
        No evaluation (origins set to 0).
      </p>
    );
  }
  const bench = NAMES[ev.benchmark];
  return (
    <section aria-labelledby="forecast-accuracy-heading" data-testid="forecast-accuracy">
      <h3 id="forecast-accuracy-heading">Accuracy by rolling origin</h3>
      <p>
        {ev.origins.length} origins, from {ev.origins[0]} values of training to{" "}
        {ev.origins[ev.origins.length - 1]}. At each one every method is refitted on the values up
        to it only and forecasts the next {result.resolved.horizon}. MASE divides each error by the
        usual one-step miss of {bench} in that training window, so forecasts further ahead can score
        above 1 and still be good. Compare the methods with each other: lower is better.
      </p>
      <div className="table-scroll">
        <table className="data-table">
          <caption>Observed on this series and period, not a general ranking of methods.</caption>
          <thead>
            <tr>
              <th scope="col">Method</th>
              <th scope="col">MAE</th>
              <th scope="col">RMSE</th>
              <th scope="col">MASE</th>
              <th scope="col">Against {bench}</th>
            </tr>
          </thead>
          <tbody>
            {ev.scores.map((s) => (
              <tr key={s.method}>
                <th scope="row">{NAMES[s.method]}</th>
                <td>{num(s.mae)}</td>
                <td>{num(s.rmse)}</td>
                <td>{num(s.mase)}</td>
                <td>
                  {s.method === ev.benchmark
                    ? "the benchmark"
                    : s.worse_than_benchmark === null
                      ? "not comparable"
                      : s.worse_than_benchmark
                        ? `worse than ${bench}`
                        : `no worse than ${bench}`}
                  {s.failed > 0 ? ` (${s.failed} origin(s) failed)` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ArSection({ result }: { result: ForecastResponse }) {
  const ar = result.ar;
  if (!ar) return null;
  return (
    <section aria-labelledby="forecast-ar-heading" data-testid="forecast-ar">
      <h3 id="forecast-ar-heading">The AR({ar.order}) model</h3>
      <p>
        Order {ar.order}, {ar.chosen_by === "aic" ? "chosen by AIC" : "as given"}; fitted on{" "}
        {integer(ar.n_eff)} rows (the first {ar.order} values only start the lags). One-step σ̂ ={" "}
        {num(ar.sigma)}. Largest root {num(ar.largest_root)}:{" "}
        {ar.stationary ? "stationary" : "not stationary (the intervals grow without bound)"}.
      </p>
      <div className="table-scroll">
        <table className="data-table">
          <caption>
            Standard errors: conditional on the first p values, valid for large samples.
          </caption>
          <thead>
            <tr>
              <th scope="col">Term</th>
              <th scope="col">Estimate</th>
              <th scope="col">SE</th>
            </tr>
          </thead>
          <tbody>
            {ar.coefficients.map((c) => (
              <tr key={c.name}>
                <th scope="row">{c.name}</th>
                <td>{num(c.estimate)}</td>
                <td>{num(c.se)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p data-testid="forecast-ljung-box">
        Ljung-Box on the residuals, {ar.ljung_box_h} lags
        {ar.ljung_box_df !== null ? `, ${ar.ljung_box_df} degrees of freedom` : ""}:{" "}
        {ar.ljung_box_p === null
          ? "not computed (see the notes)."
          : `Q = ${num(ar.ljung_box_statistic)}, p = ${num(ar.ljung_box_p)} (asymptotic). A small p says the residuals still remember their past.`}
      </p>
    </section>
  );
}

function ForecastTable({ result }: { result: ForecastResponse }) {
  const steps = Array.from({ length: result.resolved.horizon }, (_, j) => j + 1);
  return (
    <div className="table-scroll">
      <table className="data-table" data-testid="forecast-table">
        <caption>
          Point forecasts ({result.settings.log ? "medians, from the log scale" : "means"}); the
          intervals are in the chart and the CSV.
        </caption>
        <thead>
          <tr>
            <th scope="col">Steps ahead</th>
            {result.forecasts.map((f) => (
              <th scope="col" key={f.method}>
                {NAMES[f.method]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {steps.map((j) => (
            <tr key={j}>
              <th scope="row">{j}</th>
              {result.forecasts.map((f) => (
                <td key={f.method}>{num(f.point[j - 1])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FORECAST_MODELS = ["quant.series.forecast"] as const;
const COVERAGE_MODELS = ["quant.series.forecast.coverage"] as const;

function ForecastSection() {
  const { dataset, recipe } = useQuantData();
  const columns = useColumns();
  const [column, setColumn] = useState("");
  const [timeColumn, setTimeColumn] = useState("");
  const [log, setLog] = useState(false);
  const [horizonText, setHorizonText] = useState("");
  const [periodText, setPeriodText] = useState("");
  const [chosen, setChosen] = useState<Method[]>([]);
  const [orderText, setOrderText] = useState("");
  const [originsText, setOriginsText] = useState("20");
  const [initialText, setInitialText] = useState("");
  const [save, setSave] = useState(false);
  const [banded, setBanded] = useState<Method | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ForecastResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const reopened = useReopenedRun(
    FORECAST_MODELS,
    (run) => {
      const inputs = run.inputs as {
        column: number;
        time_column: number | null;
        log: boolean;
        horizon: number | null;
        period: number | null;
        methods: Method[] | null;
        ar_order: number | null;
        origins: number;
        initial: number | null;
      };
      const cols = reopenedColumns(run, dataset, recipe, [
        ["column", inputs.column],
        ["date column", inputs.time_column],
      ]);
      setColumn(cols.name(inputs.column));
      setTimeColumn(cols.name(inputs.time_column));
      setLog(inputs.log);
      setHorizonText(String(inputs.horizon ?? ""));
      setPeriodText(String(inputs.period ?? ""));
      setChosen(inputs.methods ?? []);
      setOrderText(String(inputs.ar_order ?? ""));
      setOriginsText(String(inputs.origins));
      setInitialText(String(inputs.initial ?? ""));
      return cols.note;
    },
    {
      column: [column, setColumn],
      timeColumn: [timeColumn, setTimeColumn],
      log: [log, setLog],
      horizonText: [horizonText, setHorizonText],
      periodText: [periodText, setPeriodText],
      chosen: [chosen, setChosen],
      orderText: [orderText, setOrderText],
      originsText: [originsText, setOriginsText],
      initialText: [initialText, setInitialText],
    },
  );

  const horizon = parseBounded(horizonText, 1, 100);
  const period = parseBounded(periodText, 2, 1000);
  const order = parseBounded(orderText, 1, 24);
  const origins = parseBounded(originsText, 0, 200);
  const initial = parseBounded(initialText, 10, 50000);
  const hasPeriod = period !== null && period !== "bad";
  const methods = chosen.length === 0 ? null : chosen;
  const key = JSON.stringify([
    dataset?.sha256,
    dataset?.options,
    recipe,
    column.trim(),
    timeColumn.trim(),
    log,
    horizon,
    period,
    methods,
    order,
    origins,
    initial,
  ]);
  const [error, setError] = useRefusal(key);
  const fill = () => {
    setColumn("co2_ppm");
    setTimeColumn("month");
    setPeriodText("12");
  };
  const start = useStartingSample("mauna_loa_co2", fill);
  useStartingRun("quant.series.forecast", key, setResult, setResultKey, start.started);
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: FORECAST_LESSON,
    defaults: {
      data: "mauna_loa_co2",
      log: "no",
      horizon: "",
      period: "as the data",
      methods: "",
      order: "",
      origins: "20",
      initial: "",
    },
    values: {
      data: table.data,
      log: log ? "yes" : "no",
      horizon: horizonText,
      period: periodText.trim() === table.period ? "as the data" : periodText || "none",
      methods: chosen.join(),
      order: orderText,
      origins: originsText,
      initial: initialText,
    },
    fill: async (v) => {
      const columns = await table.open(v.data as SampleId);
      setColumn(columns.value);
      setTimeColumn(columns.date);
      setPeriodText(columns.period ?? "");
      setLog(false);
      setChosen([]);
      setHorizonText(v.horizon!);
      setOrderText(v.order!);
      setOriginsText(v.origins!);
      setInitialText(v.initial!);
      setBanded("ar");
    },
    result,
    stale,
  });
  const problem =
    column.trim() === ""
      ? "Choose the column to forecast."
      : horizon === "bad"
        ? "The horizon is a whole number from 1 to 100 (or empty for the default)."
        : period === "bad"
          ? "The period is a whole number from 2 to 1,000 (or empty for none)."
          : order === "bad"
            ? "The AR order is a whole number from 1 to 24 (or empty for AIC)."
            : origins === "bad" || origins === null
              ? "Origins is a whole number from 0 to 200."
              : initial === "bad"
                ? "The initial window is a whole number of at least 10 (or empty)."
                : chosen.includes("seasonal_naive") && !hasPeriod
                  ? "Seasonal naive needs a period."
                  : null;

  function toggle(m: Method, on: boolean) {
    setChosen((c) =>
      on
        ? METHODS.map(([x]) => x).filter((x) => x === m || c.includes(x))
        : c.filter((x) => x !== m),
    );
  }

  async function run() {
    if (
      !dataset ||
      problem ||
      horizon === "bad" ||
      period === "bad" ||
      order === "bad" ||
      origins === "bad" ||
      origins === null ||
      initial === "bad"
    )
      return;
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const out = await forecastSeries({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        column: column.trim(),
        time_column: timeColumn.trim() === "" ? null : timeColumn.trim(),
        log,
        horizon,
        period,
        methods,
        ar_order: order,
        origins,
        initial,
        save_experiment: save,
        ...lesson.unsaved,
      });
      if (id !== latest.current) return;
      setResult(out);
      setResultKey(requestKey);
      reopened.forget();
      const methodsOut = out.forecasts.map((f) => f.method);
      setBanded((b) =>
        b !== null && methodsOut.includes(b)
          ? b
          : ((methodsOut.includes("ar") ? "ar" : methodsOut[0]) ?? null),
      );
    } catch (err) {
      if (id === latest.current) setError(requestError(err));
    } finally {
      if (id === latest.current) setBusy(false);
    }
  }

  const picker = (
    <DatasetPicker
      testId="forecast-dataset"
      doing="Forecasting"
      resultKey={resultKey}
      reopened={reopened}
      onPick={(d) => {
        const number = guessNumber(d, column, { label: "Column" });
        const date = guessDate(d);
        const season = seasonOf(d);
        setColumn(number.name);
        setTimeColumn(date.name);
        setPeriodText(season);
        return `${number.note} ${date.note}${season && ` Period: ${season} months.`}`;
      }}
    />
  );

  if (!dataset || start.waiting) {
    return (
      <>
        <ReopenedNote reopened={reopened} testId="forecast-reopened" />
        <div className="card">
          <NeedsData
            waiting={start.waiting}
            testId="forecast-needs-profile"
            sample="mauna_loa_co2"
            title="Carbon dioxide in the air, measured every month since 1959,"
            onUse={fill}
          >
            {picker}
          </NeedsData>
        </div>
      </>
    );
  }
  return (
    <>
      <ReopenedNote reopened={reopened} testId="forecast-reopened" />
      <Bench
        lesson={lesson}
        tryThis={TRY_THIS.forecast}
        run={result}
        stale={stale}
        empty="Choose a column, then press Forecast. The forecast and its intervals appear here."
        action={
          <button type="button" onClick={() => void run()} disabled={busy || problem !== null}>
            {busy ? "Forecasting…" : "Forecast"}
          </button>
        }
        problem={column !== "" ? problem : null}
        error={error}
        controls={
          <>
            {picker}
            <ColumnSelect
              name="column"
              plain="The numbers to look at."
              label="Column"
              columns={columns}
              value={column}
              onChange={setColumn}
            />
            <ColumnSelect
              name="timeColumn"
              plain="Puts the rows in order."
              label="Date column"
              columns={columns}
              value={timeColumn}
              onChange={setTimeColumn}
              none="None: use the order of the rows"
            />
            <label className="checkbox">
              <input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} />
              Forecast the log (every value above 0; the point becomes the median)
            </label>
            <Setting name="horizon" letter="h" plain="How far ahead to look.">
              <label>
                Horizon, steps ahead{" "}
                <span className="unit">(empty = 10, or less for a short series)</span>{" "}
                <input
                  value={horizonText}
                  onChange={(e) => setHorizonText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            <Setting name="period" plain="After how many rows the pattern repeats.">
              <label>
                Seasonal period{" "}
                <span className="unit">
                  (empty = none; 12 for monthly data with a yearly cycle)
                </span>{" "}
                <input
                  value={periodText}
                  onChange={(e) => setPeriodText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            <fieldset>
              <legend>Methods (none ticked = every method that applies)</legend>
              {METHODS.map(([m, label]) => (
                <label className="checkbox" key={m}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(m)}
                    disabled={m === "seasonal_naive" && !hasPeriod && !chosen.includes(m)}
                    onChange={(e) => toggle(m, e.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <Setting name="order" letter="p" plain="How many past values the AR method uses.">
              <label>
                AR order <span className="sr-only">p</span>{" "}
                <span className="unit">(empty = chosen by AIC, up to 12)</span>{" "}
                <input
                  value={orderText}
                  onChange={(e) => setOrderText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            <Setting
              name="origins"
              plain="How many times each method is tested on values that are already known."
            >
              <label>
                Evaluation origins <span className="unit">(0 to 200; 0 = no evaluation)</span>{" "}
                <input
                  value={originsText}
                  onChange={(e) => setOriginsText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            <Setting name="initial" plain="How many values the methods see before the first test.">
              <label>
                First training window, values{" "}
                <span className="unit">(empty = about half the series)</span>{" "}
                <input
                  value={initialText}
                  onChange={(e) => setInitialText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="forecast-result">
            {stale && (
              <p className="note" role="status">
                The choices, the recipe or the dataset have changed since this forecast: forecast
                again.
              </p>
            )}
            <GraphTabs>
              <Graph name="Forecast">
                <div className="field">
                  <label htmlFor="forecast-band">Show the intervals of</label>
                  <select
                    id="forecast-band"
                    value={banded ?? ""}
                    onChange={(e) =>
                      setBanded(e.target.value === "" ? null : (e.target.value as Method))
                    }
                  >
                    <option value="">no method</option>
                    {result.forecasts.map((f) => (
                      <option key={f.method} value={f.method}>
                        {NAMES[f.method]}
                      </option>
                    ))}
                  </select>
                </div>
                <ForecastChart result={result} banded={banded} />
                {banded !== null && (
                  <p className="note">
                    Shaded: the 80% (darker) and 95% intervals of the chosen method, approximate
                    (normal quantiles with an estimated σ). Each is right only if that method&apos;s
                    own model of the series is right.
                  </p>
                )}
              </Graph>
              {result.evaluation && (
                <Graph name="Error by steps ahead">
                  <StepChart result={result} />
                </Graph>
              )}
            </GraphTabs>
            {result.notes.length > 0 && (
              <ul data-testid="forecast-notes">
                {result.notes.map((n) => (
                  <li key={n}>
                    <Maths text={n} />
                  </li>
                ))}
              </ul>
            )}
            <BenchDetails checks={result.checks}>
              <dl className="fit-summary" data-testid="forecast-summary">
                <dt>Values</dt>
                <dd>{integer(result.resolved.t)}</dd>
                <dt>Horizon</dt>
                <dd>{result.resolved.horizon} steps ahead</dd>
                <dt>Benchmark</dt>
                <dd>{NAMES[result.resolved.benchmark]}</dd>
              </dl>
              {result.plot.k > 1 && (
                <p className="note">
                  The history shows every {result.plot.k}th value plus the last{" "}
                  {2 * result.resolved.horizon}; every statistic uses all of them.
                </p>
              )}
              <ForecastTable result={result} />
              <Accuracy result={result} />
              <ArSection result={result} />
              <CsvDownloads response={result} />
              <h3>Assumptions</h3>
              <AssumptionsList assumptions={result.assumptions} />
              <h3>Checks</h3>
              <ChecksTable checks={result.checks} format={num} />
              <p className="note">
                <Maths text={result.method_note} />
              </p>
            </BenchDetails>
          </div>
        )}
      </Bench>
    </>
  );
}

/** How often the intervals of ForecastLab contain the truth, by simulation. */
export function ForecastCoverageLab() {
  const [scenario, setScenario] = useState<Scenario>("random_walk");
  const [n, setN] = useState("30");
  const [horizon, setHorizon] = useState("1");
  const [reps, setReps] = useState("5000");
  const [level, setLevel] = useState<0.8 | 0.95>(0.95);
  const [seed, setSeed] = useState("12345");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ForecastCoverageResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const reopened = useReopenedRun(COVERAGE_MODELS, (run) => {
    const i = run.inputs as {
      scenario: Scenario;
      n: number;
      horizon: number;
      replications: number;
      level: 0.8 | 0.95;
      seed: number;
    };
    setScenario(i.scenario);
    setN(String(i.n));
    setHorizon(String(i.horizon));
    setReps(String(i.replications));
    setLevel(i.level);
    setSeed(String(i.seed));
  });
  const key = JSON.stringify([scenario, n, horizon, reps, level, seed]);
  const [error, setError] = useRefusal(key);
  useStartingRun("quant.series.forecast.coverage", key, setResult, setResultKey);
  const stale = result !== null && resultKey !== key;
  const lesson = useLesson({
    plan: FORECAST_COVERAGE_LESSON,
    defaults: {
      scenario: "random_walk",
      n: "30",
      horizon: "1",
      reps: "5000",
      level: "0.95",
      seed: "12345",
    },
    values: { scenario, n, horizon, reps, level: String(level), seed },
    fill: (v) => {
      setScenario(v.scenario as Scenario);
      setN(v.n!);
      setHorizon(v.horizon!);
      setReps(v.reps!);
      setLevel(Number(v.level) as typeof level);
      setSeed(v.seed!);
    },
    result,
    stale,
  });
  const latest = useRef(0);

  async function run() {
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const out = await runForecastCoverage({
        scenario,
        n: Number(n),
        horizon: Number(horizon),
        replications: Number(reps),
        level,
        seed: Number(seed),
        save_experiment: false,
      });
      if (id !== latest.current) return;
      setResult(out);
      setResultKey(requestKey);
      reopened.forget();
    } catch (err) {
      if (id === latest.current) setError(requestError(err));
    } finally {
      if (id === latest.current) setBusy(false);
    }
  }

  return (
    <>
      <ReopenedNote reopened={reopened} testId="forecast-coverage-reopened" />
      <Bench
        lesson={lesson}
        tryThis={TRY_THIS.forecastCoverage}
        run={result}
        stale={stale}
        empty="Press Run coverage simulation. The share of futures caught by the intervals appears here."
        action={
          <button type="button" onClick={() => void run()} disabled={busy}>
            {busy ? "Simulating…" : "Run coverage simulation"}
          </button>
        }
        error={error}
        controls={
          <>
            <div className="field-row">
              <Setting name="scenario" plain="How the invented series behaves.">
                <label>
                  Series to simulate
                  <select
                    value={scenario}
                    onChange={(e) => setScenario(e.target.value as Scenario)}
                  >
                    <option value="random_walk">Random walk (naive and drift intervals)</option>
                    <option value="ar1">AR(1), φ = 0.7 (true and fitted AR intervals)</option>
                  </select>
                </label>
              </Setting>
              <Setting name="n" letter="n" plain="How many past values the method sees.">
                <label>
                  History length <span className="sr-only">n</span>{" "}
                  <span className="unit">(20 to 1,000)</span>{" "}
                  <input type="number" value={n} onChange={(e) => setN(e.target.value)} />
                </label>
              </Setting>
              <Setting name="horizon" letter="h" plain="How far ahead to look.">
                <label>
                  Steps ahead <span className="unit">(1 to 20)</span>{" "}
                  <input
                    type="number"
                    value={horizon}
                    onChange={(e) => setHorizon(e.target.value)}
                  />
                </label>
              </Setting>
              <Setting name="reps" plain="How many series the page invents.">
                <label>
                  Simulated series <span className="unit">(100 to 20,000)</span>{" "}
                  <input type="number" value={reps} onChange={(e) => setReps(e.target.value)} />
                </label>
              </Setting>
              <Setting name="level" plain="How often the range should contain what really happens.">
                <label>
                  Interval level
                  <select
                    value={level}
                    onChange={(e) => setLevel(Number(e.target.value) as 0.8 | 0.95)}
                  >
                    <option value={0.8}>80%</option>
                    <option value={0.95}>95%</option>
                  </select>
                </label>
              </Setting>
              <Setting name="seed" plain="Fixes the luck, so you can get the same run again.">
                <label>
                  Seed
                  <input type="number" value={seed} onChange={(e) => setSeed(e.target.value)} />
                </label>
              </Setting>
            </div>
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="forecast-coverage-result">
            {stale && (
              <p className="note" role="status">
                The settings have changed since this simulation: run it again.
              </p>
            )}
            <IntervalScene
              key={result.metadata.run_id}
              tracks={result.first_intervals}
              names={ROWS}
              start={result.scenario === "random_walk" ? "naive" : "ar1_fitted"}
              yTitle="how far the forecast was above or below what happened"
              truth="what really happened"
            />
            <CoverageChart
              rows={result.rows.map((r) => ({
                name: ROWS[r.row] ?? r.row,
                coverage: r.coverage,
                low: r.band_low,
                high: r.band_high,
              }))}
              promised={result.level}
            />
            <BenchDetails checks={result.checks}>
              <div className="table-scroll">
                <table className="data-table" data-testid="forecast-coverage-table">
                  <thead>
                    <tr>
                      <th scope="col">Interval</th>
                      <th scope="col">Caught the future value</th>
                      <th scope="col">Coverage</th>
                      <th scope="col">Exact coverage</th>
                      <th scope="col">99.9% band</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.row}>
                        <th scope="row">{ROWS[r.row] ?? r.row}</th>
                        <td>
                          {integer(r.hits)} of {integer(result.replications)}
                        </td>
                        <td>{percent(r.coverage)}</td>
                        <td>{r.exact === null ? "observed only" : percent(r.exact)}</td>
                        <td>
                          {r.band_low === null || r.band_high === null
                            ? "—"
                            : `${percent(r.band_low)} to ${percent(r.band_high)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="note">
                With the true σ or the true parameters an interval is exact. With σ estimated, a z
                interval is a little too narrow; for naive and drift on a random walk the shortfall
                is known exactly (Student-t). The fitted AR(1) treats its estimates as known, so its
                coverage is only observed.
              </p>
              <h3>Checks</h3>
              <ChecksTable checks={result.checks} format={num} />
              <AssumptionsList assumptions={result.assumptions} />
            </BenchDetails>
          </div>
        )}
      </Bench>
    </>
  );
}

/** Roadmap 5.6: forecasts against simple baselines, scored fairly, with intervals checked. */
export function ForecastLab() {
  return (
    <>
      <section aria-labelledby="forecast-heading">
        <h2 id="forecast-heading" className="sr-only">
          Forecast a series
        </h2>
        <ForecastSection />
      </section>
      <p className="next-step">
        <Link href="/quant/backtest" data-testid="forecast-to-backtest">
          Turn a view about the next move into a trading rule, and backtest it
        </Link>
      </p>
    </>
  );
}
