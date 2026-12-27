"use client";

import type { Data } from "plotly.js";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import {
  type CorrelationResponse,
  type CoverageResponse,
  type ExploreResponse,
  correlateDataset,
  exploreDataset,
  runCorrelationCoverage,
  type SampleId,
} from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { reopenedColumns } from "@/lib/quant/reopen";
import { CORRELATION_LESSON, CORRELATION_COVERAGE_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { AssumptionsList } from "./AssumptionsList";
import { DatasetPicker } from "./DatasetPicker";
import { Bench, BenchDetails } from "./Bench";
import { ColumnChecks, useColumns } from "./ColumnPicker";
import { ChecksTable } from "./ChecksTable";
import { CoverageChart } from "./CoverageChart";
import { Maths } from "./Maths";
import { IntervalScene } from "./animation/IntervalScene";
import { CsvDownloads } from "./CsvDownloads";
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

const LEVELS = [0.9, 0.95, 0.99] as const;
const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : formatSig(x));
const integer = (x: number) => x.toLocaleString("en-GB");
const percent = (x: number) => `${(100 * x).toFixed(1)}%`;

type Estimate = CorrelationResponse["pairs"][number]["pearson"];

const P_LABEL: Record<Estimate["p_label"], string> = {
  exact_if_bivariate_normal: "exact if the pair is bivariate normal (not checked)",
  exact_permutation: "exact (every ordering counted)",
  approximate: "approximate",
};

function pText(e: Estimate): string {
  if (e.p_below !== null && e.p_below !== undefined) return `< ${e.p_below}`;
  return num(e.p_value);
}

function intervalText(e: Estimate): string {
  if (e.interval_low === null || e.interval_high === null) return "—";
  return `[${num(e.interval_low)}, ${num(e.interval_high)}]`;
}

function Heatmap({
  result,
  method,
}: {
  result: CorrelationResponse;
  method: "pearson" | "spearman";
}) {
  const data = useMemo<Data[]>(() => {
    const names = result.columns.map((c) => c.name);
    const k = names.length;
    const z: (number | null)[][] = Array.from({ length: k }, (_, i) =>
      Array.from({ length: k }, (_, j) => (i === j ? 1 : null)),
    );
    for (const p of result.pairs) {
      const v = p[method].value;
      z[p.a]![p.b] = v;
      z[p.b]![p.a] = v;
    }
    return [
      {
        type: "heatmap",
        x: names,
        y: names,
        z,
        zmin: -1,
        zmax: 1,
        colorscale: "RdBu",
        reversescale: true,
        // The number in every square, so the colour isn't the only way to read it.
        texttemplate: "%{z:.2f}",
        textfont: { size: 15 },
        hovertemplate: "%{y} and %{x}: %{z:.3f}<extra></extra>",
      } as Data,
    ];
  }, [result, method]);
  return (
    <PlotlyChart
      title={`${method === "pearson" ? "Pearson r" : "Spearman r_s"} for every pair of columns`}
      data={data}
      layout={{
        // Column names such as 2019 and 2030 are labels, not positions on a number line.
        yaxis: { type: "category", autorange: "reversed", automargin: true },
        xaxis: { type: "category", automargin: true },
      }}
      height={result.columns.length > 5 ? 70 * result.columns.length : undefined}
    />
  );
}

function PairScatter({ explore }: { explore: ExploreResponse }) {
  const [a, b] = explore.columns;
  if (!a || !b) return null;
  return (
    <PlotlyChart
      title={`${b.name} against ${a.name}`}
      data={[
        {
          type: explore.scatter.source_rows.length > 2000 ? "scattergl" : "scatter",
          mode: "markers",
          x: explore.scatter.values[0] ?? [],
          y: explore.scatter.values[1] ?? [],
          marker: { size: 4, color: "#2563eb", opacity: 0.6 },
        } as Data,
      ]}
      layout={{ xaxis: { title: { text: a.name } }, yaxis: { title: { text: b.name } } }}
    />
  );
}

const MATRIX_MODELS = ["quant.stats.correlation"] as const;
const COVERAGE_MODELS = ["quant.stats.correlation.coverage"] as const;

function MatrixSection() {
  const { dataset, recipe } = useQuantData();
  const columns = useColumns();
  const [names, setNames] = useState<string[]>([]);
  const [confidence, setConfidence] = useState<Confidence>(0.95);
  const [save, setSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CorrelationResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const [method, setMethod] = useState<"pearson" | "spearman">("pearson");
  const [pair, setPair] = useState(0);
  const [scatter, setScatter] = useState<ExploreResponse | null>(null);
  const latest = useRef(0);

  const reopened = useReopenedRun(
    MATRIX_MODELS,
    (run) => {
      const inputs = run.inputs as { columns: number[]; confidence: Confidence };
      const cols = reopenedColumns(
        run,
        dataset,
        recipe,
        inputs.columns.map((c) => ["column", c]),
      );
      setNames(inputs.columns.map(cols.name).filter(Boolean));
      setConfidence(inputs.confidence);
      return cols.note;
    },
    { names: [names, setNames], confidence: [confidence, setConfidence] },
  );

  const key = JSON.stringify([dataset?.sha256, dataset?.options, recipe, names, confidence]);
  const [error, setError] = useRefusal(key);
  const start = useStartingSample("lab_measurements");
  useStartingRun("quant.stats.correlation", key, setResult, setResultKey, start.started);
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: CORRELATION_LESSON,
    defaults: { data: "lab_measurements", confidence: "0.95" },
    values: { data: table.data, confidence: String(confidence) },
    fill: async (v) => {
      await table.open(v.data as SampleId);
      setNames([]);
      setConfidence(Number(v.confidence) as Confidence);
    },
    result,
    stale,
  });
  const badCount = names.length === 1 || names.length > 8;
  // Cleaning can turn text into numbers, so only the raw data is judged here.
  const tooFew = recipe.length === 0 && (dataset?.numbers ?? [0, 0]).length < 2;

  async function run() {
    if (!dataset || badCount || tooFew) return;
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const response = await correlateDataset({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        columns: names,
        confidence,
        save_experiment: save,
        ...lesson.unsaved,
      });
      if (id !== latest.current) return;
      setResult(response);
      setResultKey(requestKey);
      reopened.forget();
      setPair(0);
      setScatter(null);
    } catch (err) {
      if (id === latest.current) setError(requestError(err));
    } finally {
      if (id === latest.current) setBusy(false);
    }
  }

  async function showScatter() {
    // Only for a current result, so the scatter shows the same rows as the coefficients.
    if (!dataset || !result || stale) return;
    const p = result.pairs[pair];
    if (!p) return;
    const id = latest.current;
    setError(null);
    try {
      const explored = await exploreDataset({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        columns: [result.columns[p.a]!.name, result.columns[p.b]!.name],
        time_column: null,
        save_experiment: false,
      });
      if (id === latest.current) setScatter(explored);
    } catch (err) {
      if (id === latest.current) setError(requestError(err));
    }
  }

  const picker = (
    <DatasetPicker
      testId="correlation-dataset"
      doing="Correlating"
      resultKey={resultKey}
      reopened={reopened}
      onPick={(d) => {
        setNames([]);
        return !d.cleaned && (d.numbers ?? []).length < 2
          ? "A correlation needs two columns of numbers, and this data has fewer."
          : "Every column of numbers is compared, up to the first 8.";
      }}
    >
      ,{" "}
      <Link href="/quant/regression" data-testid="correlation-to-regression">
        fit a regression
      </Link>{" "}
      or{" "}
      <Link href="/quant/series" data-testid="correlation-to-series">
        analyse a time series
      </Link>
    </DatasetPicker>
  );

  if (!dataset || start.waiting) {
    return (
      <>
        <ReopenedNote reopened={reopened} testId="correlation-reopened" />
        <div className="card">
          <NeedsData
            waiting={start.waiting}
            testId="correlation-needs-profile"
            sample="lab_measurements"
            title="Lab measurements"
          >
            {picker}
          </NeedsData>
        </div>
      </>
    );
  }
  const name = (i: number) => result?.columns[i]?.name ?? "";
  return (
    <>
      <ReopenedNote reopened={reopened} testId="correlation-reopened" />
      <Bench
        lesson={lesson}
        run={result}
        stale={stale}
        tryThis={TRY_THIS.correlation}
        empty="Press Compute correlations. Every pair of columns appears here."
        action={
          <button type="button" onClick={() => void run()} disabled={busy || badCount || tooFew}>
            {busy ? "Computing…" : "Compute correlations"}
          </button>
        }
        problem={
          tooFew
            ? "A correlation needs two columns of numbers, and this data has fewer. Choose other data, or clean this first."
            : null
        }
        error={error}
        controls={
          <>
            {picker}
            <ColumnChecks
              label="Columns to compare (2 to 8)"
              columns={columns}
              value={names}
              onChange={setNames}
              note="None ticked means the first 8 columns of numbers."
            />
            {badCount && (
              <p className="api-error" role="alert">
                Choose 2 to 8 columns, or none.
              </p>
            )}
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
            <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="correlation-result">
            {stale && (
              <p className="note" role="status">
                The choices, the recipe or the dataset have changed since this result: compute
                again.
              </p>
            )}
            <fieldset>
              <legend>Matrix</legend>
              {(["pearson", "spearman"] as const).map((m) => (
                <label key={m} className="checkbox">
                  <input
                    type="radio"
                    name="corr-method"
                    checked={method === m}
                    onChange={() => setMethod(m)}
                  />
                  {m === "pearson" ? (
                    "Pearson r (straight-line)"
                  ) : (
                    <Maths text={"Spearman r_s (ranks)"} />
                  )}
                </label>
              ))}
            </fieldset>
            <Heatmap result={result} method={method} />
            <h3>Look at a pair</h3>
            <p className="note">
              Pearson&apos;s r only measures a straight line, so check the scatter for a curve or a
              far-off point.
            </p>
            <label>
              Pair
              <select
                value={pair}
                onChange={(e) => {
                  setPair(Number(e.target.value));
                  setScatter(null);
                }}
              >
                {result.pairs.map((p, i) => (
                  <option key={`${p.a}-${p.b}`} value={i}>
                    {name(p.a)} and {name(p.b)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => void showScatter()} disabled={stale}>
              Show scatter
            </button>
            {scatter && <PairScatter explore={scatter} />}
            <BenchDetails checks={result.checks}>
              <p className="note" data-testid="many-tests">
                {result.many_tests_note}
              </p>
              <div className="table-scroll">
                <table className="data-table" data-testid="correlation-pairs">
                  <caption>
                    {percent(result.confidence)} intervals (approximate) and two-sided p-values for
                    &quot;no correlation&quot;; each pair uses the rows where both values are valid.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Pair</th>
                      <th scope="col">n</th>
                      <th scope="col">Pearson r</th>
                      <th scope="col">Interval</th>
                      <th scope="col">p</th>
                      <th scope="col">
                        <Maths text={"Spearman r_s"} />
                      </th>
                      <th scope="col">Interval</th>
                      <th scope="col">p</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.pairs.map((p) => (
                      <tr key={`${p.a}-${p.b}`}>
                        <th scope="row">
                          {name(p.a)} and {name(p.b)}
                        </th>
                        <td>{integer(p.n)}</td>
                        <td>{num(p.pearson.value)}</td>
                        <td>{intervalText(p.pearson)}</td>
                        <td title={P_LABEL[p.pearson.p_label]}>{pText(p.pearson)}</td>
                        <td>{num(p.spearman.value)}</td>
                        <td>{intervalText(p.spearman)}</td>
                        <td title={P_LABEL[p.spearman.p_label]}>
                          {pText(p.spearman)}
                          {p.spearman.p_label === "exact_permutation" ? " (exact)" : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.pairs.some((p) => p.pearson.notes.length + p.spearman.notes.length > 0) && (
                <ul data-testid="pair-notes">
                  {result.pairs.flatMap((p) =>
                    [...new Set([...p.pearson.notes, ...p.spearman.notes])].map((note) => (
                      <li key={`${p.a}-${p.b}-${note}`}>
                        {name(p.a)} and {name(p.b)}: <Maths text={note} />
                      </li>
                    )),
                  )}
                </ul>
              )}
              <p className="note">
                Pearson&apos;s p-value is {P_LABEL.exact_if_bivariate_normal}. Spearman&apos;s is
                exact for up to 9 rows without ties, and approximate for more. All of them assume
                the rows are independent. Rows in time order usually aren&apos;t, which makes
                p-values too small, so use the time series page for those.
              </p>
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

/** How often the intervals of CorrelationLab contain the truth, by simulation. */
export function CorrelationCoverageLab() {
  const [rho, setRho] = useState("0.5");
  const [n, setN] = useState("20");
  const [reps, setReps] = useState("5000");
  const [confidence, setConfidence] = useState<Confidence>(0.95);
  const [scenario, setScenario] = useState<"normal" | "t3">("normal");
  const [seed, setSeed] = useState("12345");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CoverageResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const reopened = useReopenedRun(COVERAGE_MODELS, (run) => {
    const i = run.inputs as {
      rho: number;
      n: number;
      replications: number;
      confidence: Confidence;
      scenario: "normal" | "t3";
      seed: number;
    };
    setRho(String(i.rho));
    setN(String(i.n));
    setReps(String(i.replications));
    setConfidence(i.confidence);
    setScenario(i.scenario);
    setSeed(String(i.seed));
  });
  const key = JSON.stringify([rho, n, reps, confidence, scenario, seed]);
  const [error, setError] = useRefusal(key);
  useStartingRun("quant.stats.correlation.coverage", key, setResult, setResultKey);
  const stale = result !== null && resultKey !== key;
  const lesson = useLesson({
    plan: CORRELATION_COVERAGE_LESSON,
    defaults: {
      rho: "0.5",
      n: "20",
      reps: "5000",
      confidence: "0.95",
      scenario: "normal",
      seed: "12345",
    },
    values: { rho, n, reps, confidence: String(confidence), scenario, seed },
    fill: (v) => {
      setRho(v.rho!);
      setN(v.n!);
      setReps(v.reps!);
      setConfidence(Number(v.confidence) as Confidence);
      setScenario(v.scenario as typeof scenario);
      setSeed(v.seed!);
    },
    result,
    stale,
  });

  async function run() {
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      setResult(
        await runCorrelationCoverage({
          rho: Number(rho),
          n: Number(n),
          replications: Number(reps),
          confidence,
          scenario,
          seed: Number(seed),
          save_experiment: false,
        }),
      );
      setResultKey(requestKey);
      reopened.forget();
    } catch (err) {
      setError(requestError(err));
    } finally {
      setBusy(false);
    }
  }

  const rows = result
    ? [
        { label: "Pearson (Fisher z)", c: result.pearson },
        ...(result.spearman ? [{ label: "Spearman (Bonett-Wright)", c: result.spearman }] : []),
      ]
    : [];
  return (
    <>
      <ReopenedNote reopened={reopened} testId="correlation-coverage-reopened" />
      <Bench
        lesson={lesson}
        run={result}
        stale={stale}
        tryThis={TRY_THIS.correlationCoverage}
        empty="Press Run coverage simulation to count how many intervals contain the true value."
        action={
          <button type="button" onClick={() => void run()} disabled={busy}>
            {busy ? "Simulating…" : "Run coverage simulation"}
          </button>
        }
        error={error}
        controls={
          <>
            <div className="field-row">
              <Setting
                name="rho"
                letter="ρ"
                plain="How strongly the two columns are really linked."
              >
                <label>
                  True correlation <span className="sr-only">ρ</span>{" "}
                  <span className="unit">(between −0.99 and 0.99)</span>{" "}
                  <input
                    type="number"
                    step="0.01"
                    value={rho}
                    onChange={(e) => setRho(e.target.value)}
                  />
                </label>
              </Setting>
              <Setting name="n" letter="n" plain="How many rows each sample has.">
                <label>
                  Pairs per sample <span className="sr-only">n</span>{" "}
                  <span className="unit">(4 to 1,000)</span>{" "}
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
              <Setting name="scenario" plain="What kind of numbers the samples are.">
                <label>
                  Data
                  <select
                    value={scenario}
                    onChange={(e) => setScenario(e.target.value as "normal" | "t3")}
                  >
                    <option value="normal">Bivariate normal (assumptions hold)</option>
                    <option value="t3">
                      Heavy tails, t with 3 degrees of freedom (assumption broken)
                    </option>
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
          <div className={stale ? "stale" : undefined} data-testid="coverage-result">
            {stale && (
              <p className="note" role="status">
                The settings have changed since this simulation: run it again.
              </p>
            )}
            <IntervalScene
              key={result.metadata.run_id}
              tracks={result.first_intervals}
              names={{ pearson: "Pearson (Fisher z)", spearman: "Spearman (Bonett-Wright)" }}
              start="pearson"
              yTitle="correlation, from −1 to 1"
              truth="the true correlation"
            />
            <CoverageChart
              rows={rows.map(({ label, c }) => ({
                name: label,
                coverage: c.coverage,
                low: c.nominal_band_low,
                high: c.nominal_band_high,
              }))}
              promised={result.confidence}
            />
            <BenchDetails checks={result.checks}>
              <div className="table-scroll">
                <table className="data-table" data-testid="coverage-table">
                  <thead>
                    <tr>
                      <th scope="col">Interval</th>
                      <th scope="col">True value</th>
                      <th scope="col">Contained it</th>
                      <th scope="col">Coverage</th>
                      <th scope="col">A perfect method lands in</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ label, c }) => (
                      <tr key={label}>
                        <th scope="row">
                          <Maths text={label} />
                        </th>
                        <td>{num(c.target)}</td>
                        <td>
                          {integer(c.hits)} of {integer(result.replications)}
                        </td>
                        <td>{percent(c.coverage)}</td>
                        <td>
                          {percent(c.nominal_band_low)} to {percent(c.nominal_band_high)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.exact_pearson_coverage !== null && (
                <p data-testid="exact-coverage">
                  Exact coverage of the Pearson interval for bivariate normal data at this ρ and n:{" "}
                  <strong>{percent(result.exact_pearson_coverage)}</strong> (from the exact
                  distribution of r, not simulated). The method is approximate, so a small gap from{" "}
                  {percent(result.confidence)} is normal.
                </p>
              )}
              {result.scenario === "t3" && (
                <p className="note" data-testid="heavy-tails">
                  Heavy tails break the interval&apos;s assumption, and no formula gives the exact
                  coverage here, so this count is only what was observed. Spearman&apos;s true value
                  has no formula here either, so it isn&apos;t counted.
                </p>
              )}
              {result.perfect_spearman > 0 && (
                <p className="note">
                  {integer(result.perfect_spearman)} samples had <Maths text={"r_s"} /> = ±1: their
                  interval is a single point and counts as a miss.
                </p>
              )}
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

/** Roadmap 5.3: correlation matrices with intervals, and how far to trust the intervals. */
export function CorrelationLab() {
  return (
    <>
      <section aria-labelledby="corr-heading">
        <h2 id="corr-heading" className="sr-only">
          Every pair of columns
        </h2>
        <MatrixSection />
      </section>
    </>
  );
}
