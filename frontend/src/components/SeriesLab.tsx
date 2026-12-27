"use client";

import type { Data } from "plotly.js";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { type SeriesResponse, analyseSeries, type SampleId } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { guessDate, guessNumber, seasonOf } from "@/lib/quant/guess";
import { reopenedColumns } from "@/lib/quant/reopen";
import { SERIES_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { AssumptionsList } from "./AssumptionsList";
import { DatasetPicker } from "./DatasetPicker";
import { Bench, BenchDetails } from "./Bench";
import { ColumnSelect, useColumns } from "./ColumnPicker";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { ReopenedNote } from "./ReopenedNote";
import { Setting } from "./Setting";
import { SaveRun } from "./RunName";
import { useReopenedRun } from "./useReopenedRun";
import { useLesson } from "./Lesson";
import { NeedsData } from "./NeedsData";
import { useStartingRun } from "./useStartingRun";
import { useLessonData } from "./useLessonData";
import { useStartingSample } from "./useStartingSample";
import { useRefusal } from "./useRefusal";

type Transform = SeriesResponse["transform"];
type Annualise = 4 | 12 | 52 | 252;
type Deterministic = "c" | "ct";

const TRANSFORMS: [Transform, string][] = [
  ["none", "none (the values as they are)"],
  ["log", "natural log"],
  ["difference", "difference (change from the previous value)"],
  ["simple_return", "simple return ((x − previous) / previous)"],
  ["log_return", "log return (ln(x / previous))"],
];
const ANNUALISE: [Annualise, string][] = [
  [252, "252 (trading days)"],
  [52, "52 (weeks)"],
  [12, "12 (months)"],
  [4, "4 (quarters)"],
];
const READING: Record<string, string> = {
  stationary: "Stationary: ADF rejects a unit root and KPSS does not reject stationarity.",
  unit_root: "Unit root: KPSS rejects stationarity and ADF does not reject a unit root.",
  conflicting:
    "Conflicting: both reject. Common near a unit root, with a break or with a trend the setting leaves out.",
  inconclusive: "Inconclusive: neither rejects. The series may be too short to tell.",
};

/** What each transformed line shows, in words. */
const SHOWN: Record<Transform, string> = {
  none: "Values",
  log: "Natural log",
  difference: "Change from the value before",
  simple_return: "Return since the value before",
  log_return: "Log return since the value before",
};

const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : formatSig(x));
const isReturn = (t: Transform) => t === "simple_return" || t === "log_return";

/** A whole number in [lo, hi] from a text box; "" is null (the server's default). */
export function parseBounded(text: string, lo: number, hi: number): number | null | "bad" {
  const t = text.trim();
  if (t === "") return null;
  if (!/^\d+$/.test(t)) return "bad";
  const n = Number(t);
  return n >= lo && n <= hi ? n : "bad";
}

function SeriesChart({ result }: { result: SeriesResponse }) {
  const p = result.plot;
  const x = p.dates ?? p.positions;
  const data = useMemo<Data[]>(() => {
    const lines: Data[] = [
      { type: "scatter", mode: "lines", name: result.column.name, x, y: p.values } as Data,
    ];
    if (p.transformed) {
      lines.push({
        type: "scatter",
        mode: "lines",
        name: `${SHOWN[result.transform]} (right axis)`,
        x,
        y: p.transformed,
        yaxis: "y2",
      } as Data);
    }
    return lines;
  }, [p, x, result.column.name, result.transform]);
  return (
    <PlotlyChart
      title={`${result.column.name} in time order${p.transformed ? `, and its ${SHOWN[result.transform].toLowerCase()}` : ""}`}
      data={data}
      layout={{
        xaxis: { title: { text: p.dates ? "Date" : "Position" } },
        yaxis: { title: { text: result.column.name } },
        ...(p.transformed
          ? { yaxis2: { title: { text: SHOWN[result.transform] }, overlaying: "y", side: "right" } }
          : {}),
      }}
    />
  );
}

function RollingChart({ result }: { result: SeriesResponse }) {
  const p = result.plot;
  const x = p.dates ?? p.positions;
  const annual = result.summary.annualise;
  return (
    <PlotlyChart
      title={`Rolling standard deviation, trailing window of ${result.summary.window}${annual ? `, annualised (×√${annual})` : ""}`}
      data={[
        {
          type: "scatter",
          mode: "lines",
          name: `Spread of the last ${result.summary.window} values`,
          x,
          y: p.rolling_sd,
          connectgaps: false,
        } as Data,
      ]}
      layout={{
        xaxis: { title: { text: p.dates ? "Date" : "Position" } },
        yaxis: { title: { text: "Standard deviation" }, rangemode: "tozero" },
      }}
    />
  );
}

function BarsChart({
  title,
  values,
  band,
  bartlett,
}: {
  title: string;
  values: (number | null)[];
  band: number;
  bartlett?: number[];
}) {
  const lags = values.map((_, i) => i + 1);
  const data: Data[] = [
    { type: "bar", name: title, x: lags, y: values, marker: { color: "#2563eb" } } as Data,
    {
      type: "scatter",
      mode: "lines",
      name: "Range for pure noise (approximate)",
      x: [0.5, lags.length + 0.5, null, 0.5, lags.length + 0.5],
      y: [band, band, null, -band, -band],
      line: { color: "#dc2626", dash: "dash" },
    } as Data,
  ];
  if (bartlett) {
    data.push({
      type: "scatter",
      mode: "lines",
      name: "Range if the memory stops there (approximate)",
      x: [...lags, null, ...lags],
      y: [...bartlett, null, ...bartlett.map((b) => -b)],
      line: { color: "#9333ea", dash: "dot", shape: "hvh" },
    } as Data);
  }
  return (
    <PlotlyChart
      title={title}
      data={data}
      layout={{
        xaxis: { title: { text: "Lag (steps apart)" } },
        yaxis: { title: { text: title }, range: [-1, 1] },
      }}
    />
  );
}

function Autocorrelation({ result }: { result: SeriesResponse }) {
  const a = result.autocorrelation;
  const lb = result.ljung_box;
  return (
    <section aria-labelledby="series-acf-heading" data-testid="series-acf">
      <h3 id="series-acf-heading">Autocorrelation</h3>
      <BarsChart
        title="Autocorrelation"
        values={a.acf}
        band={a.white_noise_band}
        bartlett={a.bartlett_band}
      />
      <BarsChart title="Partial autocorrelation" values={a.pacf} band={a.white_noise_band} />
      <p className="note">
        Bands are approximate 95% bands: <Maths text={"±1.96/√n"} /> = ±{num(a.white_noise_band)} if
        the values were independent; Bartlett&apos;s band at lag k if the autocorrelations from lag
        k on were zero. About 1 lag in 20 crosses a 95% band by chance alone.
      </p>
      <p data-testid="ljung-box">
        Ljung-Box over {lb.h} lags: Q = {num(lb.statistic)} on {lb.df} degrees of freedom, p ={" "}
        {lb.p_below ? `< ${lb.p_below}` : num(lb.p_value)} (asymptotic). A small p says the values
        are not independent; a large p does not prove they are.
      </p>
    </section>
  );
}

function Stationarity({ result }: { result: SeriesResponse }) {
  const st = result.stationarity;
  if (!st.run) {
    return (
      <section aria-labelledby="series-tests-heading" data-testid="series-tests">
        <h3 id="series-tests-heading">Stationarity tests</h3>
        <p className="note">
          <Maths text={st.note ?? ""} />
        </p>
      </section>
    );
  }
  const adf = st.adf;
  const kpss = st.kpss;
  const kpssP =
    kpss?.p_bound === "below"
      ? "< 0.01"
      : kpss?.p_bound === "above"
        ? "> 0.10"
        : num(kpss?.p_value);
  return (
    <section aria-labelledby="series-tests-heading" data-testid="series-tests">
      <h3 id="series-tests-heading">Stationarity tests</h3>
      <div className="table-scroll">
        <table className="data-table">
          <caption>
            Both tests with {st.deterministic === "c" ? "a constant" : "a constant and a trend"}.
            Their nulls are opposite, so they are read together. p-values are asymptotic.
          </caption>
          <thead>
            <tr>
              <th scope="col">Test</th>
              <th scope="col">Null hypothesis</th>
              <th scope="col">Statistic</th>
              <th scope="col">p</th>
              <th scope="col">Detail</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">ADF</th>
              <td>has a unit root</td>
              <td>{num(adf?.statistic)}</td>
              <td>
                {adf?.p_below
                  ? `< ${adf.p_below}`
                  : adf?.p_above
                    ? `> ${adf.p_above}`
                    : num(adf?.p_value)}
              </td>
              <td>
                {adf?.note ?? `${adf?.lags ?? "—"} lags chosen by AIC (at most ${adf?.maxlag})`}
              </td>
            </tr>
            <tr>
              <th scope="row">KPSS</th>
              <td>is stationary</td>
              <td>{num(kpss?.statistic)}</td>
              <td>{kpssP}</td>
              <td>{kpss?.note ?? `bandwidth ${kpss?.bandwidth ?? "—"}`}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p data-testid="series-reading">
        <strong>Joint reading at 5%:</strong>{" "}
        {st.reading ? READING[st.reading] : "not available (a test could not be computed)."}
      </p>
      {st.note && (
        <p className="note">
          <Maths text={st.note ?? ""} />
        </p>
      )}
    </section>
  );
}

function Decomposition({ result }: { result: SeriesResponse }) {
  const p = result.plot;
  const x = p.dates ?? p.positions;
  if (!result.decomposed || !p.trend || !p.seasonal || !p.remainder) return null;
  const part = (name: string, y: number[]) =>
    ({ type: "scatter", mode: "lines", name, x, y }) as Data;
  return (
    <section aria-labelledby="series-stl-heading" data-testid="series-stl">
      <h3 id="series-stl-heading">Decomposition (STL)</h3>
      <PlotlyChart
        title={`Trend, seasonal and remainder, period ${result.summary.period}`}
        data={[
          part("Trend", p.trend),
          part("Season", p.seasonal),
          part("What is left", p.remainder),
        ]}
        layout={{ xaxis: { title: { text: p.dates ? "Date" : "Position" } } }}
      />
      <p className="note">
        Additive: series = trend + seasonal + remainder. Trend window {result.summary.trend_window},
        seasonal window 7{result.summary.stl_robust ? ", robust weights" : ""}. A description of the
        data, not a model of how they were made.
      </p>
    </section>
  );
}

function AnalyseSection() {
  const { dataset, recipe } = useQuantData();
  const columns = useColumns();
  const [column, setColumn] = useState("");
  const [timeColumn, setTimeColumn] = useState("");
  const [transform, setTransform] = useState<Transform>("none");
  const [windowText, setWindowText] = useState("");
  const [annualise, setAnnualise] = useState<Annualise | null>(null);
  const [lagsText, setLagsText] = useState("");
  const [periodText, setPeriodText] = useState("");
  const [robust, setRobust] = useState(false);
  const [deterministic, setDeterministic] = useState<Deterministic>("c");
  const [save, setSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SeriesResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const reopened = useReopenedRun(
    ["quant.series.analyse"],
    (run) => {
      const inputs = run.inputs as {
        column: number;
        time_column: number | null;
        transform: Transform;
        window: number | null;
        annualise: Annualise | null;
        lags: number | null;
        period: number | null;
        stl_robust: boolean;
        deterministic: Deterministic;
      };
      const cols = reopenedColumns(run, dataset, recipe, [
        ["column", inputs.column],
        ["date column", inputs.time_column],
      ]);
      setColumn(cols.name(inputs.column));
      setTimeColumn(cols.name(inputs.time_column));
      setTransform(inputs.transform);
      setWindowText(String(inputs.window ?? ""));
      setAnnualise(inputs.annualise);
      setLagsText(String(inputs.lags ?? ""));
      setPeriodText(String(inputs.period ?? ""));
      setRobust(inputs.stl_robust);
      setDeterministic(inputs.deterministic);
      return cols.note;
    },
    {
      column: [column, setColumn],
      timeColumn: [timeColumn, setTimeColumn],
      transform: [transform, setTransform],
      windowText: [windowText, setWindowText],
      annualise: [annualise, setAnnualise],
      lagsText: [lagsText, setLagsText],
      periodText: [periodText, setPeriodText],
      robust: [robust, setRobust],
      deterministic: [deterministic, setDeterministic],
    },
  );

  const windowSize = parseBounded(windowText, 2, 1000);
  const lags = parseBounded(lagsText, 1, 200);
  const period = parseBounded(periodText, 2, 1000);
  const sentAnnualise = isReturn(transform) ? annualise : null;
  const sentRobust = period !== null && period !== "bad" ? robust : false;
  const key = JSON.stringify([
    dataset?.sha256,
    dataset?.options,
    recipe,
    column.trim(),
    timeColumn.trim(),
    transform,
    windowSize,
    sentAnnualise,
    lags,
    period,
    sentRobust,
    deterministic,
  ]);
  const [error, setError] = useRefusal(key);
  const fill = () => {
    setColumn("price");
    setTimeColumn("date");
  };
  const start = useStartingSample("random_walk_prices", fill);
  useStartingRun("quant.series.analyse", key, setResult, setResultKey, start.started);
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: SERIES_LESSON,
    defaults: {
      data: "random_walk_prices",
      transform: "none",
      window: "",
      lags: "",
      period: "as the data",
      deterministic: "c",
    },
    values: {
      data: table.data,
      transform,
      window: windowText,
      lags: lagsText,
      period: periodText.trim() === table.period ? "as the data" : periodText || "none",
      deterministic,
    },
    fill: async (v) => {
      const columns = await table.open(v.data as SampleId);
      setColumn(columns.value);
      setTimeColumn(columns.date);
      setTransform(v.transform as Transform);
      setWindowText(v.window!);
      setAnnualise(null);
      setLagsText(v.lags!);
      setPeriodText(v.period === "none" ? "" : (columns.period ?? ""));
      setRobust(false);
      setDeterministic(v.deterministic as Deterministic);
    },
    result,
    stale,
  });
  const problem =
    column.trim() === ""
      ? "Choose the column to analyse."
      : windowSize === "bad"
        ? "The window is a whole number from 2 to 1,000 (or empty for the default)."
        : lags === "bad"
          ? "Lags is a whole number from 1 to 200 (or empty for the default)."
          : period === "bad"
            ? "The period is a whole number from 2 to 1,000 (or empty for none)."
            : null;

  async function run() {
    if (!dataset || problem || windowSize === "bad" || lags === "bad" || period === "bad") return;
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const out = await analyseSeries({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        column: column.trim(),
        time_column: timeColumn.trim() === "" ? null : timeColumn.trim(),
        transform,
        window: windowSize,
        annualise: sentAnnualise,
        lags,
        period,
        stl_robust: sentRobust,
        deterministic,
        save_experiment: save,
        ...lesson.unsaved,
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

  const picker = (
    <DatasetPicker
      testId="series-dataset"
      doing="Analysing"
      resultKey={resultKey}
      reopened={reopened}
      onPick={(d) => {
        const number = guessNumber(d, column, { label: "Column" });
        const date = guessDate(d);
        const season = seasonOf(d);
        setColumn(number.name);
        setTimeColumn(date.name);
        setPeriodText(season);
        setAnnualise(null);
        return `${number.note} ${date.note}${season && ` Period: ${season} months.`}`;
      }}
    />
  );

  if (!dataset || start.waiting) {
    return (
      <>
        <ReopenedNote reopened={reopened} testId="series-reopened" />
        <div className="card">
          <NeedsData
            waiting={start.waiting}
            testId="series-needs-profile"
            sample="random_walk_prices"
            title="Random-walk prices"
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
      <ReopenedNote reopened={reopened} testId="series-reopened" />
      <Bench
        lesson={lesson}
        tryThis={TRY_THIS.series}
        run={result}
        stale={stale}
        empty="Choose a column, then press Analyse. The series and its graphs appear here."
        action={
          <button type="button" onClick={() => void run()} disabled={busy || problem !== null}>
            {busy ? "Analysing…" : "Analyse"}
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
            <Setting name="transform" plain="What is done to the values before they are analysed.">
              <label>
                Transform
                <select
                  value={transform}
                  onChange={(e) => setTransform(e.target.value as Transform)}
                >
                  {TRANSFORMS.map(([t, label]) => (
                    <option key={t} value={t}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </Setting>
            <Setting
              name="window"
              plain="How many neighbouring values each spread is worked out from."
            >
              <label>
                Rolling window <span className="unit">(values; empty = 20, or n if shorter)</span>{" "}
                <input
                  value={windowText}
                  onChange={(e) => setWindowText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            {isReturn(transform) && (
              <Setting name="annualise" plain="States the spread per year.">
                <label>
                  Annualise the rolling SD <span className="unit">(periods per year)</span>{" "}
                  <select
                    value={annualise ?? ""}
                    onChange={(e) =>
                      setAnnualise(
                        e.target.value === "" ? null : (Number(e.target.value) as Annualise),
                      )
                    }
                  >
                    <option value="">no</option>
                    {ANNUALISE.map(([a, label]) => (
                      <option key={a} value={a}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </Setting>
            )}
            <Setting name="lags" plain="How many steps back the autocorrelation graph goes.">
              <label>
                ACF and PACF lags{" "}
                <span className="unit">(empty = the default, about 10 log₁₀ n)</span>{" "}
                <input
                  value={lagsText}
                  onChange={(e) => setLagsText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            <Setting name="period" plain="After how many rows the pattern repeats.">
              <label>
                Seasonal period for STL{" "}
                <span className="unit">
                  (empty = no decomposition; 12 for monthly data with a yearly cycle)
                </span>{" "}
                <input
                  value={periodText}
                  onChange={(e) => setPeriodText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            {period !== null && period !== "bad" && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={robust}
                  onChange={(e) => setRobust(e.target.checked)}
                />
                Robust STL (outliers move the trend and season less)
              </label>
            )}
            <Setting
              name="deterministic"
              plain="What counts as normal for this series: a fixed level or a steady trend."
            >
              <label>
                Stationarity tests include
                <select
                  value={deterministic}
                  onChange={(e) => setDeterministic(e.target.value as Deterministic)}
                >
                  <option value="c">a constant (a level)</option>
                  <option value="ct">a constant and a trend</option>
                </select>
              </label>
            </Setting>
            <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="series-result">
            {stale && (
              <p className="note" role="status">
                The choices, the recipe or the dataset have changed since this analysis: analyse
                again.
              </p>
            )}
            <GraphTabs>
              <Graph name="Series">
                <SeriesChart result={result} />
              </Graph>
              <Graph name="Rolling spread">
                <RollingChart result={result} />
              </Graph>
              <Graph name="Autocorrelation">
                <Autocorrelation result={result} />
              </Graph>
              {result.decomposed && (
                <Graph name="Trend and season">
                  <Decomposition result={result} />
                </Graph>
              )}
            </GraphTabs>
            {result.notes.length > 0 && (
              <ul data-testid="series-notes">
                {result.notes.map((n) => (
                  <li key={n}>
                    <Maths text={n} />
                  </li>
                ))}
              </ul>
            )}
            <BenchDetails checks={result.checks}>
              {result.plot.k > 1 && (
                <p className="note">
                  Charts show every {result.plot.k}th value (at most{" "}
                  {result.plot.cap.toLocaleString("en-GB")}
                  ); every statistic uses all of them.
                </p>
              )}
              <dl className="fit-summary" data-testid="series-summary">
                <dt>Values analysed</dt>
                <dd>
                  {result.summary.n.toLocaleString("en-GB")}
                  {result.summary.n !== result.summary.n_levels &&
                    ` (from ${result.summary.n_levels.toLocaleString("en-GB")} values of the column)`}
                </dd>
                <dt>Mean and standard deviation</dt>
                <dd>
                  {num(result.summary.mean)} and {num(result.summary.sd)}
                </dd>
              </dl>
              <Stationarity result={result} />
              <CsvDownloads response={result} />
              <h3>Assumptions</h3>
              <AssumptionsList assumptions={result.assumptions} />
              <h3>Checks</h3>
              <ChecksTable checks={result.checks} format={num} />
              <p className="note">
                {result.method_note} statsmodels {result.statsmodels_version}, pandas{" "}
                {result.pandas_version}.
              </p>
            </BenchDetails>
          </div>
        )}
      </Bench>
    </>
  );
}

/** Roadmap 5.5: one column in time order, its memory, its stationarity and its season. */
export function SeriesLab() {
  return (
    <section aria-labelledby="series-heading">
      <h2 id="series-heading" className="sr-only">
        Analyse a series
      </h2>
      <AnalyseSection />
      <p className="next-step">
        <Link href="/quant/forecast" data-testid="series-to-forecast">
          Forecast this series against simple baselines
        </Link>
      </p>
    </section>
  );
}
