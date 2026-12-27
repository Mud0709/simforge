"use client";

import type { Data, Layout, Shape } from "plotly.js";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { type ExploreResponse, exploreDataset, type SampleId } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { guessDate } from "@/lib/quant/guess";
import { reopenedColumns } from "@/lib/quant/reopen";
import { EXPLORE_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { AssumptionsList } from "./AssumptionsList";
import { DatasetPicker } from "./DatasetPicker";
import { Bench, BenchDetails } from "./Bench";
import { ColumnChecks, ColumnSelect, useColumns } from "./ColumnPicker";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { ReopenedNote } from "./ReopenedNote";
import { SaveRun } from "./RunName";
import { useReopenedRun } from "./useReopenedRun";
import { useLesson } from "./Lesson";
import { NeedsData } from "./NeedsData";
import { useStartingRun } from "./useStartingRun";
import { useLessonData } from "./useLessonData";
import { useStartingSample } from "./useStartingSample";
import { useRefusal } from "./useRefusal";

const MAX_COLUMNS = 8;
const POINTS = "#2563eb";
const GAP = "rgba(234, 88, 12, 0.18)";
const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : formatSig(x));
const integer = (x: number) => x.toLocaleString("en-GB");

/**
 * The scatter matrix as a Plotly figure. With exactly two columns the lower half is a single
 * panel, and Plotly's splom fails to draw it when the upper half and diagonal are hidden, so
 * two columns are drawn as one ordinary scatter plot (the same panel, with named axes).
 */
export function scatterMatrixFigure(result: ExploreResponse): {
  data: Data[];
  layout: Partial<Layout>;
} {
  const text = result.scatter.source_rows.map((r) => `row ${r}`);
  // A few rows get dots big enough to see; many rows get small ones that don't merge.
  const few = result.scatter.source_rows.length <= 200;
  const marker = { size: few ? 7 : 3, color: POINTS, opacity: few ? 0.75 : 0.5 };
  if (result.columns.length === 2) {
    const [x, y] = result.columns;
    return {
      data: [
        {
          type: "scatter",
          mode: "markers",
          x: result.scatter.values[0] ?? [],
          y: result.scatter.values[1] ?? [],
          marker,
          text,
          name: `${y!.name} against ${x!.name}`,
        } as Data,
      ],
      layout: {
        showlegend: false,
        dragmode: "select",
        xaxis: { title: { text: x!.name } },
        yaxis: { title: { text: y!.name } },
      },
    };
  }
  const trace = {
    type: "splom",
    dimensions: result.columns.map((c, i) => ({
      label: c.name,
      values: result.scatter.values[i] ?? [],
    })),
    showupperhalf: false,
    diagonal: { visible: false },
    marker,
    text,
  } as unknown as Data;
  return { data: [trace], layout: { showlegend: false, dragmode: "select" } };
}

function ScatterMatrix({ result }: { result: ExploreResponse }) {
  const { data, layout } = useMemo(() => scatterMatrixFigure(result), [result]);
  return (
    <PlotlyChart
      title={`Scatter matrix of ${result.columns.map((c) => c.name).join(", ")}`}
      data={data}
      layout={layout}
      // More than three columns need more height than the page's usual chart.
      height={result.columns.length > 3 ? 140 * result.columns.length : undefined}
    />
  );
}

function TimeChart({ result, i }: { result: ExploreResponse; i: number }) {
  const time = result.time!;
  const column = result.columns[i]!;
  const { data, layout } = useMemo(() => {
    const shapes: Partial<Shape>[] = time.gaps.map((g) => ({
      type: "rect",
      xref: "x",
      yref: "paper",
      x0: g.start,
      x1: g.end,
      y0: 0,
      y1: 1,
      fillcolor: GAP,
      line: { width: 0 },
    }));
    return {
      data: [
        {
          type: time.times.length > 2000 ? "scattergl" : "scatter",
          mode: "lines+markers",
          x: time.times,
          y: time.values[i] ?? [],
          connectgaps: false,
          marker: { size: 5, color: POINTS },
          line: { width: 1, color: POINTS },
          name: column.name,
        } as Data,
      ],
      layout: {
        xaxis: { title: { text: time.column }, type: "date" },
        yaxis: { title: { text: column.name } },
        showlegend: false,
        shapes,
      } as Partial<Layout>,
    };
  }, [time, column, i]);
  return (
    <PlotlyChart title={`${column.name} against ${time.column}`} data={data} layout={layout} />
  );
}

function Results({ result }: { result: ExploreResponse }) {
  const order = result.time ? `time order (by ${result.time.column})` : "the table's row order";
  // One column has no scatter plot: its time plot then comes first.
  const hasPairs = result.columns.length >= 2;
  const scatter = (
    <Graph key="scatter" name="Scatter matrix">
      {" "}
      <p className="note" data-testid="scatter-subset">
        {result.scatter.k === 1
          ? `All ${integer(result.scatter.n_complete)} complete rows are drawn`
          : `Every k-th complete row is drawn, k = ${result.scatter.k} (${integer(
              result.scatter.source_rows.length,
            )} of ${integer(result.scatter.n_complete)})`}
        ; a row is complete when every chosen column holds a valid number. Statistics use every row.
      </p>
      {result.columns.length >= 2 ? (
        <ScatterMatrix result={result} />
      ) : (
        <p className="note">Choose two or more columns for a scatter matrix.</p>
      )}
      {result.scatter.pair_counts.length > 0 && (
        <details>
          <summary>Rows holding both values, per pair of columns</summary>
          <ul>
            {result.scatter.pair_counts.map((p) => (
              <li key={`${p.a}-${p.b}`}>
                {result.columns[p.a]?.name} and {result.columns[p.b]?.name}: {integer(p.complete)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Graph>
  );
  const timeNote = result.time && (
    <>
      {" "}
      <p className="note" data-testid="time-summary">
        {integer(result.time.rows_left_out)} rows without a valid date are left out.{" "}
        {result.time.median_interval_days === null
          ? "Fewer than two distinct timestamps: no interval and no gaps."
          : `Median interval ${num(result.time.median_interval_days)} days; ${integer(
              result.time.gaps_total,
            )} gaps (intervals over 1.5 × the median, shaded; a heuristic).`}{" "}
        {result.time.repeated > 0 &&
          `${integer(result.time.repeated)} repeated timestamps are kept, not merged.`}
        {result.time.k > 1 && ` Every k-th dated row is drawn, k = ${result.time.k}.`}
      </p>
      {result.time.gaps.length > 0 && (
        <details>
          <summary>
            Gaps (showing {result.time.gaps.length} of {result.time.gaps_total})
          </summary>
          <ul data-testid="gap-list">
            {result.time.gaps.map((g) => (
              <li key={g.start}>
                {g.start} to {g.end}: {num(g.days)} days
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
  return (
    <>
      <GraphTabs>
        {hasPairs && scatter}
        {result.time &&
          result.columns.map((c, i) => (
            <Graph key={c.index} name={`${c.name} over time`}>
              <TimeChart result={result} i={i} />
              {timeNote}
            </Graph>
          ))}
        {!hasPairs && scatter}
      </GraphTabs>
      <BenchDetails checks={result.checks}>
        <h3>Columns</h3>
        <div className="table-scroll">
          <table className="data-table" data-testid="explore-columns">
            <thead>
              <tr>
                <th scope="col">Column</th>
                <th scope="col">Valid values</th>
                <th scope="col">Mean</th>
                <th scope="col">Standard deviation</th>
                <th scope="col">Min</th>
                <th scope="col">Max</th>
                <th scope="col">Lag-1 autocorrelation</th>
                <th scope="col">Pairs used</th>
              </tr>
            </thead>
            <tbody>
              {result.columns.map((c) => (
                <tr key={c.index}>
                  <th scope="row">{c.name}</th>
                  <td>{integer(c.summary?.count ?? 0)}</td>
                  <td>{num(c.summary?.mean)}</td>
                  <td>{num(c.summary?.std)}</td>
                  <td>{num(c.summary?.min)}</td>
                  <td>{num(c.summary?.max)}</td>
                  <td>{num(c.lag1)}</td>
                  <td>{integer(c.lag1_pairs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note" data-testid="lag1-order">
          The lag-1 autocorrelation r₁ measures how much each value resembles the next one, in{" "}
          {order}. Near +1, neighbouring values are alike. Near 0, there is no straight-line link to
          the row before. Below 0, high and low values tend to take turns. It means little if the
          rows are in no special order.
        </p>
        <CsvDownloads response={result} /> <h3>Assumptions</h3>
        <AssumptionsList assumptions={result.assumptions} />
        <h3>Checks</h3>
        <ChecksTable checks={result.checks} format={integer} />
        <p className="note">
          <Maths text={result.method_note} />
        </p>
      </BenchDetails>
    </>
  );
}

/**
 * Roadmap 5.2: explore the cleaned table chosen on the dataset page: summaries, the lag-1
 * autocorrelation, a scatter matrix and time plots with gaps. The file stays in memory.
 */
export function ExploreLab() {
  const { dataset, recipe } = useQuantData();
  const columns = useColumns();
  const [names, setNames] = useState<string[]>([]);
  const [timeColumn, setTimeColumn] = useState("");
  const [save, setSave] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<ExploreResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const reopened = useReopenedRun(
    ["quant.data.explore"],
    (run) => {
      const inputs = run.inputs as { columns: number[]; time_column: number | null };
      const cols = reopenedColumns(run, dataset, recipe, [
        ...inputs.columns.map((c): [string, number] => ["column", c]),
        ["date column", inputs.time_column],
      ]);
      setNames(inputs.columns.map(cols.name).filter(Boolean));
      setTimeColumn(cols.name(inputs.time_column));
      return cols.note;
    },
    { names: [names, setNames], timeColumn: [timeColumn, setTimeColumn] },
  );

  const key = JSON.stringify([dataset?.sha256, dataset?.options, recipe, names, timeColumn]);
  const [error, setError] = useRefusal(key);
  const fill = () => setTimeColumn("date");
  const start = useStartingSample("lab_measurements", fill);
  useStartingRun("quant.data.explore", key, setResult, setResultKey, start.started);
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: EXPLORE_LESSON,
    defaults: { data: "lab_measurements" },
    values: { data: table.data },
    fill: async (v) => {
      const columns = await table.open(v.data as SampleId);
      setNames([]);
      setTimeColumn(columns.date || "date");
    },
    result,
    stale,
  });
  const tooMany = names.length > MAX_COLUMNS;

  async function explore() {
    if (!dataset || tooMany) return;
    const id = ++latest.current;
    const requestKey = key;
    setStatus("running");
    setError(null);
    try {
      const response = await exploreDataset({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        columns: names,
        time_column: timeColumn.trim() === "" ? null : timeColumn.trim(),
        save_experiment: save,
        ...lesson.unsaved,
      });
      if (id !== latest.current) return;
      setResult(response);
      setResultKey(requestKey);
      reopened.forget();
    } catch (err) {
      if (id !== latest.current) return;
      setError(requestError(err));
    } finally {
      if (id === latest.current) setStatus("idle");
    }
  }

  const picker = (
    <DatasetPicker
      testId="explore-dataset"
      doing="Exploring"
      resultKey={resultKey}
      reopened={reopened}
      onPick={(d) => {
        const date = guessDate(d);
        setNames([]);
        setTimeColumn(date.name);
        return `Every column of numbers is plotted, up to the first ${MAX_COLUMNS}. ${date.note}`;
      }}
    >
      , or{" "}
      <Link href="/quant/correlation" data-testid="explore-to-correlation">
        measure correlations
      </Link>
      ,{" "}
      <Link href="/quant/regression" data-testid="explore-to-regression">
        fit a regression
      </Link>{" "}
      or{" "}
      <Link href="/quant/series" data-testid="explore-to-series">
        analyse a time series
      </Link>
    </DatasetPicker>
  );

  return (
    <section aria-labelledby="explore-heading">
      <h2 id="explore-heading" className="sr-only">
        Explore
      </h2>
      <ReopenedNote reopened={reopened} testId="explore-reopened" />
      <Bench
        lesson={lesson}
        run={result}
        stale={stale}
        // The first number is about the first column, so it has to be plotted again.
        comparable={names.length === 0 || names.includes(result?.columns[0]?.name ?? "")}
        tryThis={TRY_THIS.explore}
        empty="Press Explore to plot the columns and summarise each one."
        action={
          dataset &&
          !start.waiting && (
            <button
              type="button"
              onClick={() => void explore()}
              disabled={status === "running" || tooMany}
            >
              {status === "running" ? "Exploring…" : "Explore"}
            </button>
          )
        }
        error={error}
        controls={
          <>
            {!dataset || start.waiting ? (
              <NeedsData
                waiting={start.waiting}
                testId="explore-needs-profile"
                sample="lab_measurements"
                title="Lab measurements"
                onUse={fill}
              >
                {picker}
              </NeedsData>
            ) : (
              <>
                {picker}
                <ColumnChecks
                  label={`Columns to plot (up to ${MAX_COLUMNS})`}
                  columns={columns}
                  value={names}
                  onChange={setNames}
                  note={`None ticked means the first ${MAX_COLUMNS} columns of numbers.`}
                />

                {tooMany && (
                  <p className="api-error" role="alert">
                    At most {MAX_COLUMNS} columns: remove {names.length - MAX_COLUMNS}.
                  </p>
                )}
                <ColumnSelect
                  name="timeColumn"
                  plain="Puts the rows in order."
                  label="Date column"
                  columns={columns}
                  value={timeColumn}
                  onChange={setTimeColumn}
                  none="None: no time plots"
                />

                <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
              </>
            )}
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="explore-result">
            {stale && (
              <p className="note" role="status">
                The choices, the recipe or the dataset have changed since this result: explore
                again.
              </p>
            )}
            <Results result={result} />
          </div>
        )}
      </Bench>
    </section>
  );
}
