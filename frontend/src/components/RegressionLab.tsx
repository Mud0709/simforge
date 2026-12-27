"use client";

import type { Data } from "plotly.js";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import {
  type OlsCoverageResponse,
  type OlsResponse,
  fitOls,
  runOlsCoverage,
  type SampleId,
} from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { guessPair } from "@/lib/quant/guess";
import { reopenedColumns } from "@/lib/quant/reopen";
import { REGRESSION_LESSON, REGRESSION_COVERAGE_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { AssumptionsList } from "./AssumptionsList";
import { DatasetPicker } from "./DatasetPicker";
import { Bench, BenchDetails } from "./Bench";
import { ColumnChecks, ColumnSelect, useColumns } from "./ColumnPicker";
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
import { useStartingRun } from "./useStartingRun";
import { useLessonData } from "./useLessonData";
import { useStartingSample } from "./useStartingSample";
import { useRefusal } from "./useRefusal";

type Confidence = 0.9 | 0.95 | 0.99;
type Hc = "HC0" | "HC1" | "HC2" | "HC3";

const LEVELS = [0.9, 0.95, 0.99] as const;
const HC_TYPES: Hc[] = ["HC0", "HC1", "HC2", "HC3"];
const MAX_PREDICTORS = 10;
const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : formatSig(x));
const integer = (x: number) => x.toLocaleString("en-GB");
const percent = (x: number) => `${(100 * x).toFixed(1)}%`;

function pText(p: number | null | undefined, below: number | null | undefined): string {
  if (below !== null && below !== undefined) return `< ${below}`;
  return num(p);
}

function interval(low: number | null | undefined, high: number | null | undefined): string {
  if (low === null || low === undefined || high === null || high === undefined) return "—";
  return `[${num(low)}, ${num(high)}]`;
}

/** One predictor: the data and the fitted line across the range of x. */
function FitChart({ result }: { result: OlsResponse }) {
  const plot = result.residual_plot;
  const data = useMemo<Data[]>(() => {
    if (!plot?.x) return [];
    const xs = plot.x;
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const b0 = result.intercept ? (result.coefficients[0]?.estimate ?? null) : 0;
    const b1 = result.coefficients[result.intercept ? 1 : 0]?.estimate ?? null;
    const points = {
      type: xs.length > 2000 ? "scattergl" : "scatter",
      mode: "markers",
      name: "Data",
      x: xs,
      y: plot.y,
      marker: { size: 7, color: "#2563eb", opacity: 0.6 },
    } as Data;
    // An estimate that overflowed is null: draw the data without a wrong line.
    if (b0 === null || b1 === null) return [points];
    return [
      points,
      {
        type: "scatter",
        mode: "lines",
        name: "Best fit line",
        x: [lo, hi],
        y: [b0 + b1 * lo, b0 + b1 * hi],
        line: { color: "#dc2626", width: 2 },
      } as Data,
    ];
  }, [plot, result]);
  if (!plot?.x) return null;
  const predictor = result.predictors[0]?.name ?? "x";
  return (
    <PlotlyChart
      title={`${result.response.name} against ${predictor}, with the best fit line`}
      data={data}
      layout={{
        xaxis: { title: { text: predictor } },
        yaxis: { title: { text: result.response.name } },
      }}
    />
  );
}

/** The fit first, then the two plots that say whether to believe it. */
function Graphs({ result }: { result: OlsResponse }) {
  const plot = result.residual_plot;
  const qq = result.qq;
  return (
    <GraphTabs>
      <Graph name="Fit">
        <FitChart result={result} />
      </Graph>
      {plot && (
        <Graph name="Residuals">
          <p className="note">
            Residuals against fitted values: look for a curve (a straight line is the wrong shape)
            or a funnel (the spread changes, so the classical errors can be wrong; use the robust
            ones).
            {plot.k > 1 && ` Every ${plot.k}th row is drawn; every row is used.`}
          </p>
          <PlotlyChart
            title="Residuals against fitted values"
            data={[
              {
                type: plot.fitted.length > 2000 ? "scattergl" : "scatter",
                mode: "markers",
                x: plot.fitted,
                y: plot.residuals,
                marker: { size: 6, color: "#2563eb", opacity: 0.6 },
              } as Data,
            ]}
            layout={{
              xaxis: { title: { text: "Predicted value" } },
              yaxis: { title: { text: "Residual (actual − predicted)" }, zeroline: true },
            }}
          />
        </Graph>
      )}
      {qq && (
        <Graph name="Normal Q-Q">
          <p className="note">
            Normal Q-Q plot: if the errors are normal, the points lie near the line y = x. Curved
            ends mean heavy or light tails.
            {qq.left_out > 0 && ` ${qq.left_out} row(s) with leverage 1 are left out.`}
          </p>
          <PlotlyChart
            title="Normal Q-Q plot of the standardised residuals"
            data={[
              {
                type: "scatter",
                mode: "markers",
                x: qq.theoretical,
                y: qq.standardised,
                marker: { size: 6, color: "#2563eb" },
              } as Data,
              {
                type: "scatter",
                mode: "lines",
                x: [qq.theoretical[0] ?? -3, qq.theoretical[qq.theoretical.length - 1] ?? 3],
                y: [qq.theoretical[0] ?? -3, qq.theoretical[qq.theoretical.length - 1] ?? 3],
                line: { color: "#9ca3af", dash: "dash" },
              } as Data,
            ]}
            layout={{
              showlegend: false,
              xaxis: { title: { text: "Normal quantile" } },
              yaxis: { title: { text: "Standardised residual" } },
            }}
          />
        </Graph>
      )}
    </GraphTabs>
  );
}

function Diagnostics({ result }: { result: OlsResponse }) {
  return (
    <details data-testid="diagnostics">
      <summary>Diagnostics: is the straight-line model reasonable?</summary>
      <h3>Influential rows</h3>
      <p className="note">
        Cook&apos;s distance measures how much the fit moves if a row is removed; above 4/n is a
        rule of thumb for a closer look, not a reason to delete the row. {result.high_leverage}{" "}
        row(s) have leverage above <Maths text={"2p/n"} /> (unusual x values).
      </p>
      {result.cooks.length > 0 && (
        <div className="table-scroll">
          <table className="data-table" data-testid="cooks-table">
            <thead>
              <tr>
                <th scope="col">Row in the file</th>
                <th scope="col">Cook&apos;s distance</th>
                <th scope="col">Leverage</th>
              </tr>
            </thead>
            <tbody>
              {result.cooks.map((c) => (
                <tr key={c.row}>
                  <td>{c.row}</td>
                  <td>{num(c.distance)}</td>
                  <td>{num(c.leverage)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h3>Tests (asymptotic: trustworthy for large n)</h3>
      <div className="table-scroll">
        <table className="data-table" data-testid="tests-table">
          <thead>
            <tr>
              <th scope="col">Test</th>
              <th scope="col">Asks</th>
              <th scope="col">Statistic</th>
              <th scope="col">p</th>
            </tr>
          </thead>
          <tbody>
            {result.tests.map((t) => (
              <tr key={t.id}>
                <th scope="row">{t.name}</th>
                <td>
                  {t.id === "breusch_pagan"
                    ? "Does the spread of the residuals change with the predictors?"
                    : "Are the residuals normal (skewness and kurtosis)?"}
                </td>
                <td>{t.note ?? num(t.statistic)}</td>
                <td>{pText(t.p_value, t.p_below)}</td>
              </tr>
            ))}
            {result.durbin_watson && (
              <tr>
                <th scope="row">Durbin-Watson</th>
                <td>
                  In date order ({result.durbin_watson.time_column.name}), do neighbouring residuals
                  resemble each other? About 2 means no; near 0, yes; near 4, they alternate (a
                  reading that assumes an intercept). Rows left out are bridged
                  {result.durbin_watson.rows_left_out > 0 &&
                    `; ${integer(result.durbin_watson.rows_left_out)} row(s) without a valid date are left out`}
                  .
                </td>
                <td data-testid="durbin-watson">{num(result.durbin_watson.statistic)}</td>
                <td>no p-value</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="note">
        A small p means data like this would be surprising if the assumption were true. A large p
        doesn&apos;t prove that it is true.
      </p>
    </details>
  );
}

const FIT_MODELS = ["quant.stats.ols"] as const;
const METHOD_NAME = {
  classical: "Usual (classical)",
  HC0: "Robust HC0",
  HC1: "Robust HC1",
  HC2: "Robust HC2",
  HC3: "Robust HC3",
} as const;
const COVERAGE_MODELS = ["quant.stats.ols.coverage"] as const;

function FitSection() {
  const { dataset, recipe } = useQuantData();
  const columns = useColumns();
  const [response, setResponse] = useState("");
  const [predictors, setPredictors] = useState<string[]>([]);
  const [intercept, setIntercept] = useState(true);
  const [confidence, setConfidence] = useState<Confidence>(0.95);
  const [robust, setRobust] = useState<Hc[]>(["HC3"]);
  const [timeColumn, setTimeColumn] = useState("");
  const [save, setSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OlsResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const reopened = useReopenedRun(
    FIT_MODELS,
    (run) => {
      const inputs = run.inputs as {
        response: number;
        predictors: number[];
        intercept: boolean;
        confidence: Confidence;
        robust: Hc[];
        time_column: number | null;
      };
      const cols = reopenedColumns(run, dataset, recipe, [
        ["response column", inputs.response],
        ...inputs.predictors.map((c): [string, number] => ["predictor column", c]),
        ["date column", inputs.time_column],
      ]);
      setResponse(cols.name(inputs.response));
      setPredictors(inputs.predictors.map(cols.name).filter(Boolean));
      setTimeColumn(cols.name(inputs.time_column));
      setIntercept(inputs.intercept);
      setConfidence(inputs.confidence);
      setRobust(inputs.robust);
      return cols.note;
    },
    {
      response: [response, setResponse],
      predictors: [predictors, setPredictors],
      intercept: [intercept, setIntercept],
      confidence: [confidence, setConfidence],
      robust: [robust, setRobust],
      timeColumn: [timeColumn, setTimeColumn],
    },
  );

  const key = JSON.stringify([
    dataset?.sha256,
    dataset?.options,
    recipe,
    response.trim(),
    predictors,
    intercept,
    confidence,
    robust,
    timeColumn.trim(),
  ]);
  const [error, setError] = useRefusal(key);
  const fill = () => {
    setResponse("y");
    setPredictors(["x"]);
  };
  const start = useStartingSample("unequal_spread", fill);
  useStartingRun("quant.stats.ols", key, setResult, setResultKey, start.started);
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: REGRESSION_LESSON,
    defaults: { data: "unequal_spread", intercept: "yes", confidence: "0.95" },
    values: {
      data: table.data,
      intercept: intercept ? "yes" : "no",
      confidence: String(confidence),
    },
    fill: async (v) => {
      await table.open(v.data as SampleId);
      fill();
      setTimeColumn("");
      setIntercept(v.intercept === "yes");
      setConfidence(Number(v.confidence) as Confidence);
      setRobust(["HC3"]);
    },
    result,
    stale,
  });
  const problem =
    response.trim() === ""
      ? "Choose the response column."
      : predictors.length === 0
        ? "Name at least one predictor."
        : predictors.length > MAX_PREDICTORS
          ? `At most ${MAX_PREDICTORS} predictors: remove ${predictors.length - MAX_PREDICTORS}.`
          : null;

  async function run() {
    if (!dataset || problem) return;
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const out = await fitOls({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        response: response.trim(),
        predictors,
        intercept,
        confidence,
        robust,
        time_column: timeColumn.trim() === "" ? null : timeColumn.trim(),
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
      testId="regression-dataset"
      doing="Fitting"
      resultKey={resultKey}
      reopened={reopened}
      onPick={(d) => {
        const pair = guessPair(d);
        setResponse(pair.response);
        setPredictors(pair.predictors);
        setTimeColumn("");
        return pair.note;
      }}
    >
      , or{" "}
      <Link href="/quant/series" data-testid="regression-to-series">
        analyse a time series
      </Link>{" "}
      (rows in time order are rarely independent)
    </DatasetPicker>
  );

  if (!dataset || start.waiting) {
    return (
      <>
        <ReopenedNote reopened={reopened} testId="regression-reopened" />
        <div className="card">
          <NeedsData
            waiting={start.waiting}
            testId="regression-needs-profile"
            sample="unequal_spread"
            title="Line with unequal spread"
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
      <ReopenedNote reopened={reopened} testId="regression-reopened" />
      <Bench
        lesson={lesson}
        run={result}
        stale={stale}
        tryThis={TRY_THIS.regression}
        empty="Choose the columns, then press Fit. The line appears here."
        action={
          <button type="button" onClick={() => void run()} disabled={busy || problem !== null}>
            {busy ? "Fitting…" : "Fit"}
          </button>
        }
        problem={predictors.length > 0 || response !== "" ? problem : null}
        error={error}
        controls={
          <>
            {picker}
            <ColumnSelect
              name="response"
              plain="What you want to explain."
              letter="y"
              label="Response (the column to explain, y)"
              columns={columns}
              value={response}
              onChange={setResponse}
            />
            <ColumnChecks
              label={`Predictors (the columns that explain it, up to ${MAX_PREDICTORS})`}
              columns={columns}
              value={predictors}
              onChange={setPredictors}
            />
            <Setting name="intercept" plain="Where the line starts, at x = 0.">
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={intercept}
                  onChange={(e) => setIntercept(e.target.checked)}
                />
                Fit an intercept <span className="unit">(almost always wanted)</span>
              </label>
            </Setting>
            <Setting
              name="confidence"
              plain="How often a range like this should contain the true value."
            >
              <label>
                Confidence level
                <select
                  value={confidence}
                  onChange={(e) => setConfidence(Number(e.target.value) as Confidence)}
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l * 100}%
                    </option>
                  ))}
                </select>
              </label>
            </Setting>
            <fieldset>
              <legend>Robust standard errors to show beside the classical ones</legend>
              {HC_TYPES.map((hc) => (
                <label key={hc} className="checkbox">
                  <input
                    type="checkbox"
                    checked={robust.includes(hc)}
                    onChange={(e) =>
                      setRobust(
                        e.target.checked
                          ? HC_TYPES.filter((h) => h === hc || robust.includes(h))
                          : robust.filter((h) => h !== hc),
                      )
                    }
                  />
                  {hc}
                  {hc === "HC3" ? " (recommended)" : ""}
                </label>
              ))}
            </fieldset>
            <ColumnSelect
              name="timeColumn"
              plain="Puts the rows in order."
              label="Date column"
              columns={columns}
              value={timeColumn}
              onChange={setTimeColumn}
              none="None: leave out Durbin-Watson"
            />
            <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="regression-result">
            {stale && (
              <p className="note" role="status">
                The choices, the recipe or the dataset have changed since this fit: fit again.
              </p>
            )}
            <Graphs result={result} />
            {result.notes.length > 0 && (
              <ul data-testid="regression-notes">
                {result.notes.map((n) => (
                  <li key={n}>
                    <Maths text={n} />
                  </li>
                ))}
              </ul>
            )}
            <BenchDetails checks={result.checks}>
              <div className="table-scroll">
                <table className="data-table" data-testid="coefficients">
                  <caption>
                    {percent(result.confidence)} intervals and two-sided p-values for &quot;this
                    coefficient is 0&quot;. Classical: exact if the line is the right shape and the
                    errors are independent, normal and equally spread. Robust: asymptotic, no
                    equal-spread assumption.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Term</th>
                      <th scope="col">Estimate</th>
                      <th scope="col">Standard error</th>
                      <th scope="col">Interval</th>
                      <th scope="col">p</th>
                      {result.robust.map((hc) => (
                        <th key={hc} scope="col">
                          {hc} SE and interval
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.coefficients.map((c) => (
                      <tr key={c.name}>
                        <th scope="row">{c.name}</th>
                        <td>{num(c.estimate)}</td>
                        <td>{num(c.se)}</td>
                        <td>{interval(c.interval_low, c.interval_high)}</td>
                        <td>{pText(c.p_value, c.p_below)}</td>
                        {c.robust.map((h) => (
                          <td key={h.type}>
                            {num(h.se)} {interval(h.interval_low, h.interval_high)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <dl className="fit-summary" data-testid="fit-summary">
                <dt>Rows used</dt>
                <dd>
                  {integer(result.fit.n_used)}
                  {result.fit.n_dropped > 0 &&
                    ` (${integer(result.fit.n_dropped)} left out for a missing value)`}
                </dd>
                <dt>R²{result.fit.r2_kind === "uncentred" ? " (uncentred)" : ""}</dt>
                <dd data-testid="r2">
                  {num(result.fit.r2)} (adjusted {num(result.fit.adj_r2)})
                </dd>
                <dt>Residual standard deviation s</dt>
                <dd>{num(result.fit.s)}</dd>
                {result.fit.f !== null && (
                  <>
                    <dt>
                      F test (all slopes 0; {result.fit.f_df1} and {result.fit.f_df2} degrees of
                      freedom)
                    </dt>
                    <dd>
                      F = {num(result.fit.f)}, p = {pText(result.fit.f_p, result.fit.f_p_below)}
                    </dd>
                  </>
                )}
                <dt>Condition number of the predictors</dt>
                <dd>{num(result.fit.kappa)}</dd>
              </dl>
              <p className="note" data-testid="meaning">
                A coefficient is how much the fitted {result.response.name} changes when its
                predictor goes up by 1 <em>and the other predictors stay the same</em>. The standard
                error is roughly how much it would vary from sample to sample. p is the chance of a
                t at least this far from 0 <em>if the coefficient were really 0</em>. A large p
                doesn&apos;t prove there is no effect. R² never falls when you add a predictor, so a
                higher one doesn&apos;t always mean a better model. Regression is not causation.
              </p>
              <Diagnostics result={result} />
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

/** How often the intervals of RegressionLab contain the truth, by simulation. */
export function RegressionCoverageLab() {
  const [n, setN] = useState("30");
  const [reps, setReps] = useState("5000");
  const [confidence, setConfidence] = useState<Confidence>(0.95);
  const [scenario, setScenario] = useState<"equal" | "unequal">("unequal");
  const [seed, setSeed] = useState("12345");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OlsCoverageResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const reopened = useReopenedRun(COVERAGE_MODELS, (run) => {
    const i = run.inputs as {
      n: number;
      replications: number;
      confidence: Confidence;
      scenario: "equal" | "unequal";
      seed: number;
    };
    setN(String(i.n));
    setReps(String(i.replications));
    setConfidence(i.confidence);
    setScenario(i.scenario);
    setSeed(String(i.seed));
  });
  const key = JSON.stringify([n, reps, confidence, scenario, seed]);
  const [error, setError] = useRefusal(key);
  useStartingRun("quant.stats.ols.coverage", key, setResult, setResultKey);
  const stale = result !== null && resultKey !== key;
  const lesson = useLesson({
    plan: REGRESSION_COVERAGE_LESSON,
    defaults: { n: "30", reps: "5000", confidence: "0.95", scenario: "unequal", seed: "12345" },
    values: { n, reps, confidence: String(confidence), scenario, seed },
    fill: (v) => {
      setN(v.n!);
      setReps(v.reps!);
      setConfidence(Number(v.confidence) as Confidence);
      setScenario(v.scenario as typeof scenario);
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
      const out = await runOlsCoverage({
        n: Number(n),
        replications: Number(reps),
        confidence,
        scenario,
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
      <ReopenedNote reopened={reopened} testId="regression-coverage-reopened" />
      <Bench
        lesson={lesson}
        run={result}
        stale={stale}
        tryThis={TRY_THIS.regressionCoverage}
        empty="Press Run coverage simulation to count how many intervals contain the true slope."
        action={
          <button type="button" onClick={() => void run()} disabled={busy}>
            {busy ? "Simulating…" : "Run coverage simulation"}
          </button>
        }
        error={error}
        controls={
          <>
            <div className="field-row">
              <Setting name="n" letter="n" plain="How many dots each sample has.">
                <label>
                  Rows per sample <span className="sr-only">n</span>{" "}
                  <span className="unit">(6 to 1,000)</span>{" "}
                  <input type="number" value={n} onChange={(e) => setN(e.target.value)} />
                </label>
              </Setting>
              <Setting name="reps" plain="How many samples the page invents.">
                <label>
                  Samples <span className="unit">(100 to 20,000)</span>{" "}
                  <input type="number" value={reps} onChange={(e) => setReps(e.target.value)} />
                </label>
              </Setting>
              <Setting
                name="confidence"
                plain="How often a range like this should contain the true value."
              >
                <label>
                  Confidence level
                  <select
                    value={confidence}
                    onChange={(e) => setConfidence(Number(e.target.value) as Confidence)}
                  >
                    {LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l * 100}%
                      </option>
                    ))}
                  </select>
                </label>
              </Setting>
              <Setting name="scenario" plain="How far the dots scatter around the line.">
                <label>
                  Error spread
                  <select
                    value={scenario}
                    onChange={(e) => setScenario(e.target.value as "equal" | "unequal")}
                  >
                    <option value="unequal">Grows with x (equal-spread assumption broken)</option>
                    <option value="equal">Equal everywhere (assumptions hold)</option>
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
          <div className={stale ? "stale" : undefined} data-testid="ols-coverage-result">
            {stale && (
              <p className="note" role="status">
                The settings have changed since this simulation: run it again.
              </p>
            )}
            <IntervalScene
              key={result.metadata.run_id}
              tracks={result.first_intervals}
              names={METHOD_NAME}
              start="classical"
              yTitle="slope of the line"
              truth="the true slope"
            />
            <CoverageChart
              rows={result.counts.map((c) => ({
                name: METHOD_NAME[c.method],
                coverage: c.coverage,
                low: result.nominal_band_low,
                high: result.nominal_band_high,
              }))}
              promised={result.confidence}
            />
            <BenchDetails checks={result.checks}>
              <div className="table-scroll">
                <table className="data-table" data-testid="ols-coverage-table">
                  <thead>
                    <tr>
                      <th scope="col">Interval</th>
                      <th scope="col">Contained the true slope</th>
                      <th scope="col">Coverage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.counts.map((c) => (
                      <tr key={c.method}>
                        <th scope="row">{METHOD_NAME[c.method]}</th>
                        <td>
                          {integer(c.hits)} of {integer(result.replications)}
                        </td>
                        <td>{percent(c.coverage)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p data-testid="ols-band">
                A perfect {percent(result.confidence)} method lands between{" "}
                {percent(result.nominal_band_low)} and {percent(result.nominal_band_high)} in at
                least 999 simulations out of 1,000.
              </p>
              <p className="note">
                One drawn design: x from {num(result.x_min)} to {num(result.x_max)}, largest
                leverage {num(result.max_leverage)}. Another seed draws another design and gives
                other counts. On every sample HC0&apos;s interval sits inside HC1&apos;s and
                HC2&apos;s, and HC2&apos;s inside HC3&apos;s, so along those steps the count never
                falls.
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

/** Roadmap 5.4: least squares with honest errors, and how far to trust its intervals. */
export function RegressionLab() {
  return (
    <>
      <section aria-labelledby="ols-heading">
        <h2 id="ols-heading" className="sr-only">
          Fit a line
        </h2>
        <FitSection />
      </section>
    </>
  );
}
