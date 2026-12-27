"use client";

import type { Data, Layout } from "plotly.js";
import { useMemo, useRef, useState } from "react";

import {
  type OverfitRequest,
  type OverfitResponse,
  runOverfit,
  type SampleId,
} from "@/lib/api/client";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { guessDate, guessNumber } from "@/lib/quant/guess";
import { reopenedColumns } from "@/lib/quant/reopen";
import { OVERFITTING_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { AssumptionsList } from "./AssumptionsList";
import { DatasetPicker } from "./DatasetPicker";
import { Bench, BenchDetails } from "./Bench";
import { num } from "./BacktestLab";
import { ColumnSelect, useColumns } from "./ColumnPicker";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Maths } from "./Maths";
import { gridFrom, gridSize, settingLabel } from "./OutOfSampleLab";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { Setting } from "./Setting";
import { SaveRun } from "./RunName";
import { parseBounded } from "./SeriesLab";
import { useReopenedRun } from "./useReopenedRun";
import { useLesson } from "./Lesson";
import { NeedsData } from "./NeedsData";
import { useStartingRun } from "./useStartingRun";
import { useLessonData } from "./useLessonData";
import { useStartingSample } from "./useStartingSample";
import { useRefusal } from "./useRefusal";

type Grid = OverfitRequest["grid"];
type GridKind = Grid["kind"];
type Direction = NonNullable<OverfitRequest["direction"]>;

const MODELS = ["quant.backtest.overfit"] as const;

const fixed = (x: number | null | undefined, digits = 3) =>
  x === null || x === undefined ? "—" : x.toFixed(digits);

/** The heatmap cells: label, value (null for none) and what to say about each. */
interface Cell {
  x: string;
  y: string;
  inSample: number | null;
  outOfSample: number | null;
  /** "ok", or the reason there is no value */
  state: "ok" | "invalid" | "undefined";
  best: boolean;
}

const sortedNums = (xs: number[]) => [...new Set(xs)].sort((p, q) => p - q);

/** Axis names and cells of a two-parameter grid (null for momentum, which has one). */
function gridCells(result: OverfitResponse): {
  xs: string[];
  ys: string[];
  xTitle: string;
  yTitle: string;
  cells: Cell[];
} | null {
  const grid = result.settings.grid;
  if (grid.kind === "momentum") return null;
  const isMa = grid.kind === "ma_crossover";
  const xv = sortedNums(
    isMa ? (grid as { slow: number[] }).slow : (grid as { entry: number[] }).entry,
  );
  const yv = sortedNums(
    isMa ? (grid as { fast: number[] }).fast : (grid as { window: number[] }).window,
  );
  const xs = xv.map(String);
  const ys = yv.map(String);
  const byKey = new Map<string, Cell>();
  for (const row of result.rows) {
    const c = result.configurations[row.index];
    if (!c) continue;
    const x = String(
      c.kind === "ma_crossover" ? c.slow : c.kind === "mean_reversion" ? c.entry : "",
    );
    const y = String(
      c.kind === "ma_crossover" ? c.fast : c.kind === "mean_reversion" ? c.window : "",
    );
    byKey.set(`${x}|${y}`, {
      x,
      y,
      inSample: row.in_sample_sharpe,
      outOfSample: row.out_of_sample_sharpe,
      state:
        row.in_sample_sharpe === null && row.out_of_sample_sharpe === null ? "undefined" : "ok",
      best: row.index === result.best.index,
    });
  }
  const cells: Cell[] = [];
  for (const y of ys)
    for (const x of xs)
      cells.push(
        byKey.get(`${x}|${y}`) ?? {
          x,
          y,
          inSample: null,
          outOfSample: null,
          state: "invalid",
          best: false,
        },
      );
  return {
    xs,
    ys,
    xTitle: isMa ? "slow window" : "entry threshold (SDs)",
    yTitle: isMa ? "fast window" : "window",
    cells,
  };
}

/** One heatmap on a shared symmetric scale. */
function Heat({
  title,
  grid,
  which,
  limit,
}: {
  title: string;
  grid: NonNullable<ReturnType<typeof gridCells>>;
  which: "inSample" | "outOfSample";
  limit: number;
}) {
  const data = useMemo<Data[]>(() => {
    const z: (number | null)[][] = grid.ys.map(() => grid.xs.map(() => null));
    const text: string[][] = grid.ys.map(() => grid.xs.map(() => ""));
    grid.cells.forEach((c) => {
      const i = grid.ys.indexOf(c.y);
      const j = grid.xs.indexOf(c.x);
      const v = c[which];
      z[i]![j] = v;
      const name = `${grid.yTitle} ${c.y}, ${grid.xTitle} ${c.x}`;
      text[i]![j] =
        c.state === "invalid"
          ? `${name}: invalid pair (fast ≥ slow)`
          : v === null
            ? `${name}: undefined Sharpe (constant returns or a ruin)`
            : `${name}: Sharpe ${v.toFixed(3)}`;
    });
    return [
      {
        type: "heatmap",
        x: grid.xs,
        y: grid.ys,
        z,
        text,
        zmin: -limit,
        zmax: limit,
        zmid: 0,
        colorscale: "RdBu",
        reversescale: true,
        hoverongaps: true,
        hovertemplate: "%{text}<extra></extra>",
        colorbar: { title: { text: "Sharpe ratio, per year" } },
      } as unknown as Data,
    ];
  }, [grid, which, limit]);
  const layout = useMemo<Partial<Layout>>(() => {
    const annotations = grid.cells.flatMap((c) => {
      const v = c[which];
      const marks: string[] = [];
      if (c.state !== "invalid" && v === null) marks.push("—");
      if (c.best) marks.push("★");
      if (marks.length === 0) return [];
      return [
        {
          x: c.x,
          y: c.y,
          text: marks.join(" "),
          showarrow: false,
          font: { size: 16, color: "#111111" },
          bgcolor: "rgba(255,255,255,0.75)",
        },
      ];
    });
    return {
      xaxis: { type: "category", title: { text: grid.xTitle }, automargin: true },
      yaxis: { type: "category", title: { text: grid.yTitle }, automargin: true },
      annotations,
    };
  }, [grid, which]);
  return <PlotlyChart title={title} data={data} layout={layout} />;
}

function Heatmaps({ result }: { result: OverfitResponse }) {
  const grid = useMemo(() => gridCells(result), [result]);
  const lookbackLines = useMemo<Data[]>(() => {
    if (grid !== null) return [];
    const pts = result.rows
      .map((r) => {
        const c = result.configurations[r.index];
        return { x: c && c.kind === "momentum" ? c.lookback : NaN, row: r };
      })
      .sort((p, q) => p.x - q.x);
    const best = result.best.index;
    const line = (name: string, pick: "in_sample_sharpe" | "out_of_sample_sharpe") =>
      ({
        type: "scatter",
        mode: "lines+markers",
        name,
        x: pts.map((p) => p.x),
        y: pts.map((p) => p.row[pick]),
        marker: {
          size: pts.map((p) => (p.row.index === best ? 14 : 6)),
          symbol: pts.map((p) => (p.row.index === best ? "star" : "circle")),
        },
        hovertemplate: "lookback %{x}: Sharpe %{y:.3f}<extra>" + name + "</extra>",
      }) as Data;
    return [
      line("Prices used to pick it (in-sample)", "in_sample_sharpe"),
      line("Later prices (out-of-sample)", "out_of_sample_sharpe"),
    ];
  }, [grid, result]);
  if (grid === null) {
    return (
      <>
        <p className="note">
          Momentum has one setting, the lookback. One line shows how each lookback did on the prices
          used to pick it, the other how it did on later prices. The star marks the lookback that
          was picked.
        </p>
        <PlotlyChart
          title="Sharpe ratio (annualised) against the lookback"
          data={lookbackLines}
          layout={{
            xaxis: { title: { text: "Lookback, periods" } },
            yaxis: { title: { text: "Sharpe ratio, per year" }, zeroline: true },
          }}
        />
      </>
    );
  }
  const values = grid.cells.flatMap((c) => [c.inSample, c.outOfSample]);
  const finite = values.filter((v): v is number => v !== null);
  const limit = finite.length === 0 ? 1 : Math.max(...finite.map(Math.abs), 1e-9);
  return (
    <>
      <p className="note">
        Both maps share one colour scale centred on 0 (blue is a positive Sharpe ratio, red a
        negative one, the same colour means the same number on both). The star marks the best
        in-sample setting on both maps. A dash marks an undefined Sharpe ratio (constant returns or
        a ruin).
        {result.settings.grid.kind === "ma_crossover" &&
          " Empty cells are invalid pairs (fast ≥ slow)."}
      </p>
      <div data-testid="overfit-heatmaps">
        <Heat
          title="In-sample Sharpe ratio (annualised), every setting"
          grid={grid}
          which="inSample"
          limit={limit}
        />
        <Heat
          title="Out-of-sample Sharpe ratio (annualised), every setting"
          grid={grid}
          which="outOfSample"
          limit={limit}
        />
      </div>
    </>
  );
}

function ScatterChart({ result }: { result: OverfitResponse }) {
  const data = useMemo<Data[]>(() => {
    const pts = result.rows.filter(
      (r) => r.in_sample_sharpe !== null && r.out_of_sample_sharpe !== null,
    );
    return [
      {
        type: "scatter",
        mode: "markers",
        x: pts.map((r) => r.in_sample_sharpe),
        y: pts.map((r) => r.out_of_sample_sharpe),
        text: pts.map((r) => settingLabel(result.configurations[r.index])),
        marker: {
          size: pts.map((r) => (r.index === result.best.index ? 13 : 7)),
          symbol: pts.map((r) => (r.index === result.best.index ? "star" : "circle")),
          color: "#2563eb",
          opacity: 0.75,
        },
        hovertemplate: "%{text}<br>in-sample %{x:.3f}, out-of-sample %{y:.3f}<extra></extra>",
      } as Data,
    ];
  }, [result]);
  const rho = result.degradation.rank_correlation;
  return (
    <PlotlyChart
      title={`Out-of-sample against in-sample Sharpe, one dot per setting (rank correlation ${
        rho === null ? "undefined" : rho.toFixed(3)
      }, observed, ${result.degradation.pairs} pairs)`}
      data={data}
      layout={{
        xaxis: { title: { text: "Sharpe ratio on the old prices, per year" }, zeroline: true },
        yaxis: { title: { text: "Sharpe ratio on later prices, per year" }, zeroline: true },
      }}
    />
  );
}

function SettingsTable({ result }: { result: OverfitResponse }) {
  return (
    <div className="table-scroll">
      <table data-testid="overfit-settings">
        <caption>
          Every setting tried (annualised Sharpe ratios, net of costs). In-sample uses the first
          part of the series; out-of-sample runs that setting alone over the rest, from flat, paying
          to enter. Rank 1 is the best among defined values. The maps show the same numbers.
        </caption>
        <thead>
          <tr>
            <th scope="col">Setting</th>
            <th scope="col">Sharpe, in-sample</th>
            <th scope="col">Sharpe, out-of-sample</th>
            <th scope="col">Rank, in-sample</th>
            <th scope="col">Rank, out-of-sample</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map((r) => (
            <tr key={r.index}>
              <th scope="row">
                {settingLabel(result.configurations[r.index])}
                {r.index === result.best.index ? " ★ best in-sample" : ""}
              </th>
              <td>{num(r.in_sample_sharpe)}</td>
              <td>{num(r.out_of_sample_sharpe)}</td>
              <td>{r.in_sample_rank ?? "—"}</td>
              <td>{r.out_of_sample_rank ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Degradation({ result }: { result: OverfitResponse }) {
  const { best, degradation, noise, resolved } = result;
  const rows: [string, string, string][] = [
    ["Settings tried, N", String(resolved.trials), "count (every setting in the grid)"],
    [
      "Best setting (in-sample)",
      settingLabel(result.configurations[best.index]),
      "observed (ties go to the first)",
    ],
    ["Its in-sample Sharpe, per year", num(best.in_sample_sharpe), "observed"],
    ["Its out-of-sample Sharpe, per year", num(best.out_of_sample_sharpe), "observed"],
    ["Difference (out minus in)", num(best.difference), "observed"],
    [
      "Its out-of-sample rank",
      best.out_of_sample_rank === null ? "—" : `${best.out_of_sample_rank} of ${best.ranked}`,
      "observed (1 = best out of sample)",
    ],
    [
      "Rank correlation, in against out",
      `${num(degradation.rank_correlation)} (${degradation.pairs} pairs)`,
      "observed (Spearman; no p-value, the settings are dependent)",
    ],
    [
      "Expected best Sharpe on noise, per year",
      num(noise.expected_best_sharpe),
      "asymptotic guide, independent settings, true Sharpe 0 (an upper guide: neighbouring settings are correlated)",
    ],
    [
      "E[max of N standard normals]",
      num(noise.expected_max),
      "numerical (quadrature, error below 1e-10)",
    ],
    [
      "E[max], the paper's approximation (Bailey and López de Prado)",
      num(noise.expected_max_approx),
      "approximate (— at N = 1)",
    ],
  ];
  return (
    <div className="table-scroll">
      <table data-testid="overfit-degradation">
        <caption>
          How the best in-sample setting fared on the periods it never saw, and what pure noise
          would give. A negative rank correlation is a common sign of overfitting, but this is only
          one series.
        </caption>
        <thead>
          <tr>
            <th scope="col">Quantity</th>
            <th scope="col">Value</th>
            <th scope="col">How obtained</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, value, how]) => (
            <tr key={name}>
              <th scope="row">
                <Maths text={name} />
              </th>
              <td>{value}</td>
              <td>
                <Maths text={how} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NullChart({ result }: { result: OverfitResponse }) {
  const n = result.null;
  const data = useMemo<Data[]>(
    () => [
      {
        type: "histogram",
        x: n.values,
        name: "Best result with shuffled prices",
        marker: { color: "#94a3b8" },
        hovertemplate: "best in-sample Sharpe %{x}: %{y} shuffles<extra></extra>",
      } as Data,
    ],
    [n.values],
  );
  const layout = useMemo<Partial<Layout>>(
    () => ({
      xaxis: { title: { text: "Best Sharpe ratio after shuffling, per year" } },
      yaxis: { title: { text: "Number of shuffles" } },
      shapes:
        n.observed === null
          ? []
          : [
              {
                type: "line",
                x0: n.observed,
                x1: n.observed,
                y0: 0,
                y1: 1,
                yref: "paper",
                line: { color: "#dc2626", width: 2, dash: "dash" },
              },
            ],
      annotations:
        n.observed === null
          ? []
          : [
              {
                x: n.observed,
                y: 1,
                yref: "paper",
                text: "the real prices",
                showarrow: false,
                xanchor: "left",
                font: { color: "#dc2626" },
              },
            ],
    }),
    [n.observed],
  );
  return (
    <PlotlyChart
      title={`Best in-sample Sharpe ratio after each of ${n.reps} shuffles, with the observed value`}
      data={data}
      layout={layout}
    />
  );
}

function NullSection({ result }: { result: OverfitResponse }) {
  const n = result.null;
  return (
    <>
      <div className="table-scroll">
        <table data-testid="overfit-null">
          <caption>
            Each shuffle puts the in-sample returns in a random order and reruns the whole search.
          </caption>
          <tbody>
            <tr>
              <th scope="row">Observed best in-sample Sharpe, per year</th>
              <td>{num(n.observed)}</td>
              <td>observed</td>
            </tr>
            <tr>
              <th scope="row">Monte Carlo permutation p-value</th>
              <td>{n.p_value === null ? "—" : fixed(n.p_value, 4)}</td>
              <td>
                <Maths text={"(1 + exceed) / (B + 1), valid when the returns are exchangeable"} />
              </td>
            </tr>
            <tr>
              <th scope="row">Shuffles at or above the observed value</th>
              <td>
                {n.exceed} of {n.reps}
              </td>
              <td>observed (Monte Carlo)</td>
            </tr>
            <tr>
              <th scope="row">Shuffles with every Sharpe undefined</th>
              <td>{n.undefined}</td>
              <td>counted as below the observed value</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="note">
        A small p means the search exploits the <em>order</em> of the returns (trends, mean
        reversion or volatility clustering), which shuffling destroys. It does not mean the rule is
        profitable. Shuffling is exact for exchangeable returns; the p-value is a Monte Carlo
        estimate, labelled so.
      </p>
    </>
  );
}

function DeflatedCard({ result }: { result: OverfitResponse }) {
  const d = result.deflated;
  const rows: [string, string, string][] = [
    ["PSR(0)", fixed(d.psr, 4), "asymptotic, i.i.d. returns"],
    ["DSR", fixed(d.dsr, 4), "asymptotic, i.i.d. returns"],
    ["Benchmark SR₀, per year", num(d.benchmark_annual), "numerical (√V × E[max]), asymptotic"],
    ["Benchmark SR₀, per period", num(d.benchmark), "numerical"],
    [
      "V, variance of the settings' in-sample Sharpe ratios (per period)",
      num(d.variance),
      "observed (undefined Sharpe ratios left out)",
    ],
    ["N, settings tried", String(d.trials), "count"],
    ["E[max of N standard normals]", num(d.expected_max), "numerical (quadrature)"],
    ["E[max], the paper's approximation", num(d.expected_max_approx), "approximate (— at N = 1)"],
    ["Best setting's Sharpe, per period", num(d.sharpe), "observed"],
    ["Skewness", num(d.skew), "observed (sample)"],
    ["Kurtosis (not excess)", num(d.kurtosis), "observed (sample)"],
    ["In-sample periods", String(d.periods), "count"],
  ];
  return (
    <>
      <div className="table-scroll">
        <table data-testid="overfit-deflated">
          <caption>
            Probabilistic and deflated Sharpe ratio of the best in-sample setting (Bailey and López
            de Prado), computed per period.
          </caption>
          <thead>
            <tr>
              <th scope="col">Quantity</th>
              <th scope="col">Value</th>
              <th scope="col">How obtained</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, value, how]) => (
              <tr key={name}>
                <th scope="row">
                  <Maths text={name} />
                </th>
                <td>{value}</td>
                <td>
                  <Maths text={how} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        These show how confidently the best&apos;s Sharpe ratio clears the benchmark (asymptotic,
        i.i.d. returns); 0.95 is the usual bar. They are not a p-value and not the probability of
        profit. The shuffle p and the DSR can disagree: the shuffle reruns the whole search, so it
        accounts for settings that move together, while the DSR assumes independent tries and so is
        conservative.
      </p>
    </>
  );
}

export function OverfitLab() {
  const { dataset, recipe } = useQuantData();
  const columns = useColumns();
  const [column, setColumn] = useState("");
  const [timeColumn, setTimeColumn] = useState("");
  const [kind, setKind] = useState<GridKind>("mean_reversion");
  // Each rule keeps its own list: a 1-period lookback is fine, a 1-period average is not.
  const [lists, setLists] = useState<Record<GridKind, string>>({
    momentum: "1, 5, 10, 20, 40, 60, 120",
    ma_crossover: "5, 10, 20, 40",
    mean_reversion: "10, 20",
  });
  const a = lists[kind];
  const setA = (text: string, of: GridKind = kind) => setLists((was) => ({ ...was, [of]: text }));
  const [b, setB] = useState("50, 100, 200");
  const [entry, setEntry] = useState("0.5, 1, 1.5, 2");
  const [share, setShare] = useState("0.7");
  const [direction, setDirection] = useState<Direction>("long_only");
  const [costText, setCostText] = useState("10");
  const [qText, setQText] = useState("");
  const [repsText, setRepsText] = useState("200");
  const [seedText, setSeedText] = useState("12345");
  const [save, setSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OverfitResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const reopened = useReopenedRun(
    MODELS,
    (run) => {
      const inputs = run.inputs as {
        grid: Grid;
        train_share: number;
        direction: Direction;
        cost_bps: number;
        periods_per_year: number | null;
        null_reps: number;
        seed: number;
        column: number;
        time_column: number | null;
      };
      const g = inputs.grid;
      setKind(g.kind);
      if (g.kind === "momentum") setA(g.lookback.join(", "), g.kind);
      if (g.kind === "ma_crossover") {
        setA(g.fast.join(", "), g.kind);
        setB(g.slow.join(", "));
      }
      if (g.kind === "mean_reversion") {
        setA(g.window.join(", "), g.kind);
        setEntry(g.entry.join(", "));
      }
      setShare(String(inputs.train_share));
      setDirection(inputs.direction);
      setCostText(String(inputs.cost_bps));
      setQText(inputs.periods_per_year === null ? "" : String(inputs.periods_per_year));
      setRepsText(String(inputs.null_reps));
      setSeedText(String(inputs.seed));
      const cols = reopenedColumns(run, dataset, recipe, [
        ["price column", inputs.column],
        ["date column", inputs.time_column],
      ]);
      setColumn(cols.name(inputs.column));
      setTimeColumn(cols.name(inputs.time_column));
      return cols.note;
    },
    {
      column: [column, setColumn],
      timeColumn: [timeColumn, setTimeColumn],
      kind: [kind, setKind],
      lists: [lists, setLists],
      b: [b, setB],
      entry: [entry, setEntry],
      share: [share, setShare],
      direction: [direction, setDirection],
      costText: [costText, setCostText],
      qText: [qText, setQText],
      repsText: [repsText, setRepsText],
      seedText: [seedText, setSeedText],
    },
  );

  const grid = gridFrom(kind, a, b, entry);
  const cost = Number(costText);
  const q = parseBounded(qText, 1, 100000);
  const reps = parseBounded(repsText, 100, 2000);
  const seed = parseBounded(seedText, 0, Number.MAX_SAFE_INTEGER);
  const shareValue = Number(share);
  const key = JSON.stringify([
    dataset?.sha256,
    dataset?.options,
    recipe,
    column.trim(),
    timeColumn.trim(),
    grid,
    share,
    direction,
    costText,
    q,
    reps,
    seed,
  ]);
  const [error, setError] = useRefusal(key);
  const fill = () => {
    setColumn("price");
    setTimeColumn("date");
  };
  const start = useStartingSample("random_walk_prices", fill);
  useStartingRun("quant.backtest.overfit", key, setResult, setResultKey, start.started);
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: OVERFITTING_LESSON,
    defaults: {
      data: "random_walk_prices",
      kind: "momentum",
      a: "1, 5, 10, 20, 40, 60, 120",
      share: "0.7",
      direction: "long_only",
      cost: "10",
      q: "",
      reps: "200",
      seed: "12345",
    },
    values: {
      data: table.data,
      kind,
      a,
      share,
      direction,
      cost: costText,
      q: qText,
      reps: repsText,
      seed: seedText,
    },
    fill: async (v) => {
      await table.open(v.data as SampleId);
      fill();
      setKind(v.kind as GridKind);
      setA(v.a!, "momentum");
      setShare(v.share!);
      setDirection(v.direction as Direction);
      setCostText(v.cost!);
      setQText(v.q!);
      setRepsText(v.reps!);
      setSeedText(v.seed!);
    },
    result,
    stale,
  });
  const problem =
    column.trim() === ""
      ? "Choose the price column."
      : typeof grid === "string"
        ? grid
        : share.trim() === "" ||
            !Number.isFinite(shareValue) ||
            shareValue < 0.5 ||
            shareValue > 0.9
          ? "The train share is a number from 0.5 to 0.9."
          : costText.trim() === "" || !Number.isFinite(cost) || cost < 0 || cost > 500
            ? "The cost is a number of basis points from 0 to 500."
            : q === "bad"
              ? "Periods per year is a whole number from 1 to 100,000 (or empty to suggest it)."
              : q === null && timeColumn.trim() === ""
                ? "Without a date column, give the periods per year (252 for trading days)."
                : typeof reps !== "number"
                  ? "Shuffles: a whole number from 100 to 2,000."
                  : typeof seed !== "number"
                    ? "The seed is a whole number from 0."
                    : null;

  async function run() {
    if (!dataset || problem) return;
    if (typeof grid === "string" || q === "bad") return;
    if (typeof reps !== "number" || typeof seed !== "number") return;
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const out = await runOverfit({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        column: column.trim(),
        time_column: timeColumn.trim() === "" ? null : timeColumn.trim(),
        grid,
        train_share: shareValue,
        direction,
        cost_bps: cost,
        periods_per_year: q,
        null_reps: reps,
        seed,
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
      testId="overfit-dataset"
      doing="Testing on"
      resultKey={resultKey}
      reopened={reopened}
      onPick={(d) => {
        const price = guessNumber(d, column, {
          label: "Price column",
          above0: true,
        });
        const date = guessDate(d);
        setColumn(price.name);
        setTimeColumn(date.name);
        setQText("");
        return `${price.note} ${date.note}`;
      }}
    />
  );

  return (
    <section aria-labelledby="overfit-heading">
      <h2 id="overfit-heading" className="sr-only">
        How good does the best of many settings look?
      </h2>
      {reopened.note && (
        <p className="note" role="status" data-testid="overfit-reopened">
          {reopened.note}
        </p>
      )}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <Bench
        lesson={lesson}
        tryThis={TRY_THIS.overfitting}
        run={result}
        stale={stale}
        empty="Choose a dataset, set the grid and run it. Every setting appears here, in and out of sample."
        action={
          dataset &&
          !start.waiting && (
            <button type="button" onClick={() => void run()} disabled={busy || problem !== null}>
              {busy ? "Running…" : "Run the overfitting test"}
            </button>
          )
        }
        problem={column !== "" ? problem : null}
        error={error}
        controls={
          <>
            {!dataset || start.waiting ? (
              <NeedsData
                waiting={start.waiting}
                testId="overfit-needs-profile"
                sample="random_walk_prices"
                title="Random-walk prices"
                onUse={fill}
              >
                {picker}
              </NeedsData>
            ) : (
              <>
                {picker}
                <ColumnSelect
                  name="column"
                  plain="The price on each day."
                  label="Price column (every value above 0)"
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
                <Setting name="kind" plain="When to own it and when not to.">
                  <label>
                    Rule
                    <select value={kind} onChange={(e) => setKind(e.target.value as GridKind)}>
                      <option value="momentum">momentum</option>
                      <option value="ma_crossover">moving-average crossover</option>
                      <option value="mean_reversion">mean reversion</option>
                    </select>
                  </label>
                </Setting>
                {kind === "momentum" && (
                  <Setting
                    name="a"
                    letter="L"
                    plain="How far back the rule compares today’s price. Each one is tried."
                  >
                    <label>
                      Lookbacks to try, periods <span className="unit">(comma-separated)</span>{" "}
                      <input value={a} onChange={(e) => setA(e.target.value)} />
                    </label>
                  </Setting>
                )}
                {kind === "ma_crossover" && (
                  <>
                    <Setting name="a" plain="The average that follows the price closely.">
                      <label>
                        Fast windows to try <span className="unit">(comma-separated)</span>{" "}
                        <input value={a} onChange={(e) => setA(e.target.value)} />
                      </label>
                    </Setting>
                    <Setting name="b" plain="The average that hardly moves.">
                      <label>
                        Slow windows to try{" "}
                        <span className="unit">(only pairs with fast below slow are used)</span>{" "}
                        <input value={b} onChange={(e) => setB(e.target.value)} />
                      </label>
                    </Setting>
                  </>
                )}
                {kind === "mean_reversion" && (
                  <>
                    <Setting name="a" plain="How many days the normal price is worked out from.">
                      <label>
                        Windows to try <span className="unit">(comma-separated)</span>{" "}
                        <input value={a} onChange={(e) => setA(e.target.value)} />
                      </label>
                    </Setting>
                    <Setting
                      name="entry"
                      letter="k"
                      plain="How far from normal the price must be before the rule buys."
                    >
                      <label>
                        Entry thresholds to try, SDs <span className="unit">(comma-separated)</span>{" "}
                        <input value={entry} onChange={(e) => setEntry(e.target.value)} />
                      </label>
                    </Setting>
                  </>
                )}
                {typeof grid !== "string" && (
                  <p className="note" data-testid="overfit-grid-size">
                    {gridSize(grid)} setting(s) tried. More settings means more chances to look good
                    in-sample by luck.
                  </p>
                )}
                <Setting name="share" plain="The part of the prices that is used for choosing.">
                  <label>
                    Train share (0.5 to 0.9): the first part ranks the settings, the rest judges
                    them
                    <input value={share} onChange={(e) => setShare(e.target.value)} />
                  </label>
                </Setting>
                <fieldset>
                  <legend>Direction</legend>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="overfit-direction"
                      checked={direction === "long_only"}
                      onChange={() => setDirection("long_only")}
                    />
                    long only
                  </label>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="overfit-direction"
                      checked={direction === "long_short"}
                      onChange={() => setDirection("long_short")}
                    />
                    long and short
                  </label>
                </fieldset>
                <Setting name="cost" plain="What you pay each time you buy or sell.">
                  <label>
                    Cost per unit traded, basis points
                    <input value={costText} onChange={(e) => setCostText(e.target.value)} />
                  </label>
                </Setting>
                <Setting name="q" plain="How many rows make one year.">
                  <label>
                    Periods per year{" "}
                    <span className="unit">(empty = suggested from the dates)</span>{" "}
                    <input value={qText} onChange={(e) => setQText(e.target.value)} />
                  </label>
                </Setting>
                <Setting
                  name="reps"
                  letter="B"
                  plain="How often the days are shuffled, to see what luck alone gives."
                >
                  <label>
                    Shuffles <span className="sr-only">B</span>{" "}
                    <span className="unit">(100 to 2,000)</span>{" "}
                    <input value={repsText} onChange={(e) => setRepsText(e.target.value)} />
                  </label>
                </Setting>
                <p className="note">
                  Each shuffle reruns the whole search, so large grids need fewer shuffles: about
                  400 settings is only accepted at B = 100 on a short series, and the server refuses
                  a request that would take too long.
                </p>
                <Setting name="seed" plain="Fixes the luck, so you can get the same run again.">
                  <label>
                    Seed
                    <input value={seedText} onChange={(e) => setSeedText(e.target.value)} />
                  </label>
                </Setting>
                <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
              </>
            )}
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="overfit-result">
            {stale && (
              <p className="note" role="status">
                The choices, the recipe or the dataset have changed since this run: run it again.
              </p>
            )}
            <GraphTabs>
              <Graph name="Every setting">
                <Heatmaps result={result} />
              </Graph>
              <Graph name="In-sample against out-of-sample">
                <ScatterChart result={result} />
              </Graph>
              <Graph name="Shuffled">
                <NullChart result={result} />
              </Graph>
            </GraphTabs>
            {result.notes.length > 0 && (
              <ul data-testid="overfit-notes">
                {result.notes.map((n) => (
                  <li key={n}>
                    <Maths text={n} />
                  </li>
                ))}
              </ul>
            )}
            <BenchDetails checks={result.checks}>
              <p className="note" data-testid="overfit-split">
                {result.resolved.train_periods.toLocaleString("en-GB")} in-sample and{" "}
                {result.resolved.test_periods.toLocaleString("en-GB")} out-of-sample periods,{" "}
                {result.resolved.periods_per_year} a year (
                {result.resolved.periods_per_year_source === "given"
                  ? "given"
                  : "suggested from the dates"}
                ). Sharpe ratios are annualised by{" "}
                <Maths text={`√${result.resolved.periods_per_year}`} />. In-sample Sharpe ratios
                follow the train convention (no entry cost); out-of-sample ones start flat and pay
                to enter.
              </p>
              <h3>Every setting</h3>
              <SettingsTable result={result} />
              <h3>Degradation and the noise guide</h3>
              <Degradation result={result} />
              <h3>Shuffling as a null</h3>
              <NullSection result={result} />
              <h3>Probabilistic and deflated Sharpe ratio</h3>
              <DeflatedCard result={result} />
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
    </section>
  );
}
