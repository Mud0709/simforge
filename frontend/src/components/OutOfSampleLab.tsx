"use client";

import { useRef, useState } from "react";

import {
  type SharpeCoverageResponse,
  type WalkForwardRequest,
  type WalkForwardResponse,
  runSharpeCoverage,
  runWalkForward,
  type SampleId,
} from "@/lib/api/client";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { guessDate, guessNumber } from "@/lib/quant/guess";
import { reopenedColumns } from "@/lib/quant/reopen";
import { OUT_OF_SAMPLE_LESSON, SHARPE_COVERAGE_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { AssumptionsList } from "./AssumptionsList";
import { DatasetPicker } from "./DatasetPicker";
import { Bench, BenchDetails } from "./Bench";
import { breakEven, Charts, num, pct } from "./BacktestLab";
import { ColumnSelect, useColumns } from "./ColumnPicker";
import { ChecksTable } from "./ChecksTable";
import { CoverageChart } from "./CoverageChart";
import { Maths } from "./Maths";
import { IntervalScene } from "./animation/IntervalScene";
import { CsvDownloads } from "./CsvDownloads";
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

type Grid = WalkForwardRequest["grid"];
type GridKind = Grid["kind"];
type Direction = NonNullable<WalkForwardRequest["direction"]>;
type Scenario = SharpeCoverageResponse["scenario"];
type Metrics = WalkForwardResponse["out_of_sample"];

const WF_MODELS = ["quant.backtest.walk_forward"] as const;
const COVERAGE_MODELS = ["quant.backtest.walk_forward.coverage"] as const;
const MAX_VALUES = 20;

/** A list such as "5, 10, 20": numbers in [lo, hi] (whole if `whole`), sorted, no repeats. */
export function parseList(
  text: string,
  lo: number,
  hi: number,
  whole: boolean,
): number[] | "empty" | "bad" {
  const parts = text
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
  if (parts.length === 0) return "empty";
  const pattern = whole ? /^\d+$/ : /^\d+(\.\d+)?$/;
  const values = parts.map((p) => (pattern.test(p) ? Number(p) : NaN));
  if (values.some((v) => !Number.isFinite(v) || v < lo || v > hi)) return "bad";
  const unique = [...new Set(values)].sort((x, y) => x - y);
  return unique.length > MAX_VALUES ? "bad" : unique;
}

/** The grid as the request needs it, or a message saying what to fix. */
export function gridFrom(kind: GridKind, a: string, b: string, entry: string): Grid | string {
  const many = `at most ${MAX_VALUES} values, separated by commas`;
  if (kind === "momentum") {
    const lookback = parseList(a, 1, 1000, true);
    if (typeof lookback === "string")
      return `Lookbacks are whole numbers from 1 to 1,000 (${many}).`;
    return { kind, lookback };
  }
  if (kind === "ma_crossover") {
    const fast = parseList(a, 2, 999, true);
    const slow = parseList(b, 3, 1000, true);
    if (typeof fast === "string") return `Fast windows are whole numbers from 2 to 999 (${many}).`;
    if (typeof slow === "string")
      return `Slow windows are whole numbers from 3 to 1,000 (${many}).`;
    if (!fast.some((f) => slow.some((s) => f < s)))
      return "At least one fast window must be shorter than a slow window.";
    return { kind, fast, slow };
  }
  const window = parseList(a, 5, 1000, true);
  const levels = parseList(entry, 0.25, 5, false);
  if (typeof window === "string") return `Windows are whole numbers from 5 to 1,000 (${many}).`;
  if (typeof levels === "string") return `Entry thresholds are numbers from 0.25 to 5 (${many}).`;
  return { kind, window, entry: levels };
}

/** How many settings a grid tries (MA crossover: only fast < slow pairs). */
export function gridSize(grid: Grid): number {
  if (grid.kind === "momentum") return grid.lookback.length;
  if (grid.kind === "ma_crossover")
    return grid.fast.reduce((n, f) => n + grid.slow.filter((s) => f < s).length, 0);
  return grid.window.length * grid.entry.length;
}

/** One setting in words, e.g. "fast 10, slow 50". */
export function settingLabel(s: WalkForwardResponse["configurations"][number] | undefined): string {
  if (!s) return "—";
  switch (s.kind) {
    case "momentum":
      return `lookback ${s.lookback}`;
    case "ma_crossover":
      return `fast ${s.fast}, slow ${s.slow}`;
    case "mean_reversion":
      return `window ${s.window}, entry ${s.entry}`;
    default:
      return "buy and hold";
  }
}

const interval = (x: [number, number] | null | undefined) =>
  x ? `${num(x[0])} to ${num(x[1])}` : "—";

function FoldsTable({ result }: { result: WalkForwardResponse }) {
  return (
    <div className="table-scroll">
      <table data-testid="oos-folds">
        <caption>
          Each fold chooses on its train periods and is judged on the test periods after them. The
          in-sample Sharpe ratio is usually too high, because it is the score that won. The
          out-of-sample one played no part in the choice.
        </caption>
        <thead>
          <tr>
            <th scope="col">Fold</th>
            <th scope="col">Train periods</th>
            <th scope="col">Test periods</th>
            <th scope="col">Chosen setting</th>
            <th scope="col">Sharpe, in-sample</th>
            <th scope="col">Sharpe, out-of-sample</th>
          </tr>
        </thead>
        <tbody>
          {result.folds.map((f) => (
            <tr key={f.index}>
              <th scope="row">{f.index + 1}</th>
              <td>
                {f.train_start} to {f.train_end - 1}
              </td>
              <td>
                {f.test_start} to {f.test_end - 1}
              </td>
              <td>{settingLabel(result.configurations[f.chosen])}</td>
              <td>{num(f.train_sharpe)}</td>
              <td>{num(f.test_sharpe)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OosMetrics({ result }: { result: WalkForwardResponse }) {
  const rows: [string, (m: Metrics) => string][] = [
    ["Total return", (m) => pct(m.total_return)],
    ["Annual return (geometric)", (m) => pct(m.annual_return)],
    ["Volatility, per year", (m) => pct(m.volatility)],
    ["Sharpe ratio (risk-free rate 0)", (m) => num(m.sharpe)],
    ["Largest drawdown", (m) => pct(m.max_drawdown)],
    ["Trades", (m) => String(m.trades)],
    ["Break-even cost", breakEven],
  ];
  return (
    <div className="table-scroll">
      <table data-testid="oos-metrics">
        <caption>
          Over the {result.resolved.periods.toLocaleString("en-GB")} out-of-sample periods only,{" "}
          {result.resolved.periods_per_year} a year.
        </caption>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">Out-of-sample path</th>
            <th scope="col">Buy and hold</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, f]) => (
            <tr key={label}>
              <th scope="row">
                <Maths text={label} />
              </th>
              <td>{f(result.out_of_sample)}</td>
              <td>{f(result.benchmark)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Intervals({ result }: { result: WalkForwardResponse }) {
  const u = result.uncertainty;
  const b = u.bootstrap;
  return (
    <div className="table-scroll">
      <table data-testid="oos-intervals">
        <caption>
          How sure is the out-of-sample Sharpe ratio ({num(u.sharpe)})? 95% intervals, each with how
          it was obtained.
        </caption>
        <thead>
          <tr>
            <th scope="col">Method</th>
            <th scope="col">Standard error</th>
            <th scope="col">95% interval</th>
            <th scope="col">Kind</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Lo (2002)</th>
            <td>{num(u.lo_se)}</td>
            <td>{interval(u.lo_interval)}</td>
            <td>asymptotic; assumes independent, normal-like returns</td>
          </tr>
          <tr>
            <th scope="row">Mertens (2002)</th>
            <td>{num(u.mertens_se)}</td>
            <td>{interval(u.mertens_interval)}</td>
            <td>
              asymptotic; allows skew ({num(u.skew)}) and fat tails (kurtosis {num(u.kurtosis)}),
              still assumes independence
            </td>
          </tr>
          <tr>
            <th scope="row">Stationary bootstrap, Sharpe</th>
            <td>—</td>
            <td>{interval(b.sharpe)}</td>
            <td>
              approximate; {b.reps.toLocaleString("en-GB")} resamples in blocks of about {b.block}{" "}
              periods, so short-range dependence is kept
            </td>
          </tr>
          <tr>
            <th scope="row">
              Stationary bootstrap, mean period return × {result.resolved.periods_per_year} (simple,
              not compounded: {pct(u.mean_return)})
            </th>
            <td>—</td>
            <td>{b.mean_return ? `${pct(b.mean_return[0])} to ${pct(b.mean_return[1])}` : "—"}</td>
            <td>approximate</td>
          </tr>
          <tr>
            <th scope="row">Stationary bootstrap, largest drawdown</th>
            <td>—</td>
            <td>
              {b.max_drawdown ? `${pct(b.max_drawdown[0])} to ${pct(b.max_drawdown[1])}` : "—"}
            </td>
            <td>illustrative only: no coverage evidence for a drawdown interval</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Roadmap 6.2: choose settings on past prices, judge them on later ones. */
export function OutOfSampleLab() {
  const { dataset, recipe } = useQuantData();
  const columns = useColumns();
  const [column, setColumn] = useState("");
  const [timeColumn, setTimeColumn] = useState("");
  const [kind, setKind] = useState<GridKind>("momentum");
  const [a, setA] = useState("5, 10, 20, 40, 60");
  const [b, setB] = useState("50, 100, 200");
  const [entry, setEntry] = useState("1, 1.5, 2");
  const [splitKind, setSplitKind] = useState<"holdout" | "walk_forward">("walk_forward");
  const [share, setShare] = useState("0.7");
  const [train, setTrain] = useState("250");
  const [test, setTest] = useState("125");
  const [anchored, setAnchored] = useState(false);
  const [direction, setDirection] = useState<Direction>("long_short");
  const [costText, setCostText] = useState("10");
  const [qText, setQText] = useState("");
  const [repsText, setRepsText] = useState("1000");
  const [blockText, setBlockText] = useState("");
  const [seedText, setSeedText] = useState("12345");
  const [save, setSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<WalkForwardResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const reopened = useReopenedRun(
    WF_MODELS,
    (run) => {
      const inputs = run.inputs as {
        grid: Grid;
        split: WalkForwardRequest["split"];
        direction: Direction;
        cost_bps: number;
        periods_per_year: number | null;
        bootstrap_reps: number;
        block: number | null;
        seed: number;
        column: number;
        time_column: number | null;
      };
      const g = inputs.grid;
      setKind(g.kind);
      if (g.kind === "momentum") setA(g.lookback.join(", "));
      if (g.kind === "ma_crossover") {
        setA(g.fast.join(", "));
        setB(g.slow.join(", "));
      }
      if (g.kind === "mean_reversion") {
        setA(g.window.join(", "));
        setEntry(g.entry.join(", "));
      }
      const s = inputs.split;
      if (s && s.kind === "walk_forward") {
        setSplitKind("walk_forward");
        setTrain(String(s.train));
        setTest(String(s.test));
        setAnchored(Boolean(s.anchored));
      } else if (s) {
        setSplitKind("holdout");
        setShare(String(s.train_share ?? 0.7));
      }
      setDirection(inputs.direction);
      setCostText(String(inputs.cost_bps));
      setQText(inputs.periods_per_year === null ? "" : String(inputs.periods_per_year));
      setRepsText(String(inputs.bootstrap_reps));
      setBlockText(inputs.block === null ? "" : String(inputs.block));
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
      a: [a, setA],
      b: [b, setB],
      entry: [entry, setEntry],
      splitKind: [splitKind, setSplitKind],
      share: [share, setShare],
      train: [train, setTrain],
      test: [test, setTest],
      anchored: [anchored, setAnchored],
      direction: [direction, setDirection],
      costText: [costText, setCostText],
      qText: [qText, setQText],
      repsText: [repsText, setRepsText],
      blockText: [blockText, setBlockText],
      seedText: [seedText, setSeedText],
    },
  );

  const grid = gridFrom(kind, a, b, entry);
  const cost = Number(costText);
  const q = parseBounded(qText, 1, 100000);
  const reps = parseBounded(repsText, 200, 5000);
  const block = parseBounded(blockText, 1, 12500);
  const seed = parseBounded(seedText, 0, Number.MAX_SAFE_INTEGER);
  const shareValue = Number(share);
  const trainValue = parseBounded(train, 20, 50000);
  const testValue = parseBounded(test, 20, 50000);
  const split: WalkForwardRequest["split"] | string =
    splitKind === "holdout"
      ? share.trim() !== "" && Number.isFinite(shareValue) && shareValue >= 0.5 && shareValue <= 0.9
        ? { kind: "holdout", train_share: shareValue }
        : "The train share is a number from 0.5 to 0.9."
      : typeof trainValue === "number" && typeof testValue === "number"
        ? { kind: "walk_forward", train: trainValue, test: testValue, anchored }
        : "Train and test windows are whole numbers of periods, at least 20.";
  const key = JSON.stringify([
    dataset?.sha256,
    dataset?.options,
    recipe,
    column.trim(),
    timeColumn.trim(),
    grid,
    split,
    direction,
    costText,
    q,
    reps,
    block,
    seed,
  ]);
  const [error, setError] = useRefusal(key);
  const fill = () => {
    setColumn("price");
    setTimeColumn("date");
  };
  const start = useStartingSample("momentum_prices", fill);
  useStartingRun("quant.backtest.walk_forward", key, setResult, setResultKey, start.started);
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: OUT_OF_SAMPLE_LESSON,
    defaults: {
      data: "momentum_prices",
      kind: "momentum",
      a: "5, 10, 20, 40, 60",
      split: "walk_forward",
      train: "250",
      test: "125",
      anchored: "no",
      direction: "long_short",
      cost: "10",
      q: "",
      reps: "1000",
      block: "",
      seed: "12345",
    },
    values: {
      data: table.data,
      kind,
      a,
      split: splitKind,
      train,
      test,
      anchored: anchored ? "yes" : "no",
      direction,
      cost: costText,
      q: qText,
      reps: repsText,
      block: blockText,
      seed: seedText,
    },
    fill: async (v) => {
      await table.open(v.data as SampleId);
      fill();
      setKind(v.kind as GridKind);
      setA(v.a!);
      setSplitKind(v.split as typeof splitKind);
      setTrain(v.train!);
      setTest(v.test!);
      setAnchored(v.anchored === "yes");
      setDirection(v.direction as Direction);
      setCostText(v.cost!);
      setQText(v.q!);
      setRepsText(v.reps!);
      setBlockText(v.block!);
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
        : typeof split === "string"
          ? split
          : costText.trim() === "" || !Number.isFinite(cost) || cost < 0 || cost > 500
            ? "The cost is a number of basis points from 0 to 500."
            : q === "bad"
              ? "Periods per year is a whole number from 1 to 100,000 (or empty to suggest it)."
              : q === null && timeColumn.trim() === ""
                ? "Without a date column, give the periods per year (252 for trading days)."
                : typeof reps !== "number"
                  ? "Bootstrap resamples: a whole number from 200 to 5,000."
                  : block === "bad"
                    ? "The block length is a whole number of periods (or empty for the rule)."
                    : typeof seed !== "number"
                      ? "The seed is a whole number from 0."
                      : null;

  async function run() {
    if (!dataset || problem) return;
    if (typeof grid === "string" || typeof split === "string") return;
    if (q === "bad" || typeof reps !== "number" || block === "bad" || typeof seed !== "number")
      return;
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const out = await runWalkForward({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        column: column.trim(),
        time_column: timeColumn.trim() === "" ? null : timeColumn.trim(),
        grid,
        split,
        direction,
        cost_bps: cost,
        periods_per_year: q,
        bootstrap_reps: reps,
        block,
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
      testId="oos-dataset"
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
    <>
      {reopened.note && (
        <p className="note" role="status" data-testid="oos-reopened">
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
        tryThis={TRY_THIS.outOfSample}
        run={result}
        stale={stale}
        empty="Choose a dataset, set the grid and run it. The out-of-sample path appears here."
        action={
          dataset &&
          !start.waiting && (
            <button type="button" onClick={() => void run()} disabled={busy || problem !== null}>
              {busy ? "Running…" : "Run the out-of-sample test"}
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
                testId="oos-needs-profile"
                sample="momentum_prices"
                title="Prices with momentum"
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
                  <p className="note" data-testid="oos-grid-size">
                    {gridSize(grid)} setting(s) tried in each fold. More settings means more chances
                    to look good in-sample by luck.
                  </p>
                )}
                <fieldset>
                  <legend>Split</legend>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="split"
                      checked={splitKind === "holdout"}
                      onChange={() => setSplitKind("holdout")}
                    />
                    holdout: choose on the first part, test on the rest
                  </label>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="split"
                      checked={splitKind === "walk_forward"}
                      onChange={() => setSplitKind("walk_forward")}
                    />
                    walk-forward: choose again before every test window
                  </label>
                </fieldset>
                {splitKind === "holdout" ? (
                  <Setting name="share" plain="The part of the prices that is used for choosing.">
                    <label>
                      Train share <span className="unit">(0.5 to 0.9)</span>{" "}
                      <input value={share} onChange={(e) => setShare(e.target.value)} />
                    </label>
                  </Setting>
                ) : (
                  <>
                    <Setting name="train" plain="How many days it chooses from.">
                      <label>
                        Train window, periods
                        <input value={train} onChange={(e) => setTrain(e.target.value)} />
                      </label>
                    </Setting>
                    <Setting
                      name="test"
                      plain="How many new days a choice is used for before it chooses again."
                    >
                      <label>
                        Test window, periods
                        <input value={test} onChange={(e) => setTest(e.target.value)} />
                      </label>
                    </Setting>
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        checked={anchored}
                        onChange={(e) => setAnchored(e.target.checked)}
                      />
                      anchored (train on everything so far, not only the last window)
                    </label>
                  </>
                )}
                <fieldset>
                  <legend>Direction</legend>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="oos-direction"
                      checked={direction === "long_only"}
                      onChange={() => setDirection("long_only")}
                    />
                    long only
                  </label>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="oos-direction"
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
                  plain="How many times the result is reshuffled to see how much was luck."
                >
                  <label>
                    Bootstrap resamples <span className="unit">(200 to 5,000)</span>{" "}
                    <input value={repsText} onChange={(e) => setRepsText(e.target.value)} />
                  </label>
                </Setting>
                <Setting
                  name="block"
                  plain="How many neighbouring days stay together in a reshuffle."
                >
                  <label>
                    Mean block length{" "}
                    <span className="unit">
                      (empty = the smallest b with b³ at least the periods)
                    </span>{" "}
                    <input value={blockText} onChange={(e) => setBlockText(e.target.value)} />
                  </label>
                </Setting>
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
          <div className={stale ? "stale" : undefined} data-testid="oos-result">
            {stale && (
              <p className="note" role="status">
                The choices, the recipe or the dataset have changed since this run: run it again.
              </p>
            )}
            {result.ruined && (
              <p className="api-error" role="status" data-testid="oos-ruined">
                Ruined at row {result.ruined.source_row}
                {result.ruined.date ? ` (${result.ruined.date})` : ""}: the short position lost
                everything.
              </p>
            )}
            <Charts result={result} />
            {result.notes.length > 0 && (
              <ul data-testid="oos-notes">
                {result.notes.map((n) => (
                  <li key={n}>
                    <Maths text={n} />
                  </li>
                ))}
              </ul>
            )}
            <BenchDetails checks={result.checks}>
              <FoldsTable result={result} />
              <OosMetrics result={result} />
              <Intervals result={result} />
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

const ROW_NAMES: Record<string, string> = {
  lo: "Lo (2002), standard formula",
  mertens: "Mertens (2002), allows extreme returns",
  bootstrap: "Stationary bootstrap, resampled blocks",
};

/** Roadmap 6.2: how often each interval contains a known Sharpe ratio, by simulation. */
export function SharpeCoverageLab() {
  const [scenario, setScenario] = useState<Scenario>("iid_normal");
  const [sharpe, setSharpe] = useState("0.1");
  const [n, setN] = useState("250");
  const [reps, setReps] = useState("1000");
  const [withBootstrap, setWithBootstrap] = useState(false);
  const [bootReps, setBootReps] = useState("200");
  const [seed, setSeed] = useState("12345");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SharpeCoverageResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const key = JSON.stringify([scenario, sharpe, n, reps, withBootstrap, bootReps, seed]);
  const [error, setError] = useRefusal(key);
  useStartingRun("quant.backtest.walk_forward.coverage", key, setResult, setResultKey);
  const stale = result !== null && resultKey !== key;
  const lesson = useLesson({
    plan: SHARPE_COVERAGE_LESSON,
    defaults: {
      scenario: "iid_normal",
      sharpe: "0.1",
      n: "250",
      simulated: "1000",
      bootstrap: "no",
      seed: "12345",
    },
    values: {
      scenario,
      sharpe,
      n,
      simulated: reps,
      bootstrap: withBootstrap ? "yes" : "no",
      seed,
    },
    fill: (v) => {
      setScenario(v.scenario as Scenario);
      setSharpe(v.sharpe!);
      setN(v.n!);
      setReps(v.simulated!);
      setWithBootstrap(v.bootstrap === "yes");
      setSeed(v.seed!);
    },
    result,
    stale,
  });
  const latest = useRef(0);

  const reopened = useReopenedRun(COVERAGE_MODELS, (run) => {
    const i = run.inputs as {
      scenario: Scenario;
      sharpe: number;
      n: number;
      replications: number;
      bootstrap: boolean;
      bootstrap_reps: number;
      seed: number;
    };
    setScenario(i.scenario);
    setSharpe(String(i.sharpe));
    setN(String(i.n));
    setReps(String(i.replications));
    setWithBootstrap(i.bootstrap);
    setBootReps(String(i.bootstrap_reps));
    setSeed(String(i.seed));
  });

  const srValue = Number(sharpe);
  const nValue = parseBounded(n, 50, 2000);
  const repsValue = parseBounded(reps, 100, 5000);
  const bootValue = parseBounded(bootReps, 100, 1000);
  const seedValue = parseBounded(seed, 0, Number.MAX_SAFE_INTEGER);
  const problem =
    sharpe.trim() === "" || !Number.isFinite(srValue) || srValue < -0.2 || srValue > 0.5
      ? "The true Sharpe ratio is a number from −0.2 to 0.5."
      : typeof nValue !== "number"
        ? "Returns per series: a whole number from 50 to 2,000."
        : typeof repsValue !== "number"
          ? "Simulated series: a whole number from 100 to 5,000."
          : typeof bootValue !== "number"
            ? "Bootstrap resamples: a whole number from 100 to 1,000."
            : typeof seedValue !== "number"
              ? "The seed is a whole number from 0."
              : null;

  async function run() {
    if (
      problem ||
      typeof nValue !== "number" ||
      typeof repsValue !== "number" ||
      typeof bootValue !== "number" ||
      typeof seedValue !== "number"
    )
      return;
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const out = await runSharpeCoverage({
        scenario,
        sharpe: srValue,
        n: nValue,
        replications: repsValue,
        bootstrap: withBootstrap,
        bootstrap_reps: bootValue,
        seed: seedValue,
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
      {reopened.note && (
        <p className="note" role="status">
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
        tryThis={TRY_THIS.sharpeCoverage}
        run={result}
        stale={stale}
        empty="Press Run coverage simulation. The share of intervals that caught the true Sharpe ratio appears here."
        action={
          <button type="button" onClick={() => void run()} disabled={busy || problem !== null}>
            {busy ? "Simulating…" : "Run coverage simulation"}
          </button>
        }
        problem={problem}
        error={error}
        controls={
          <>
            <div className="field-row">
              <Setting name="scenario" plain="How the invented returns behave.">
                <label>
                  Returns to simulate
                  <select
                    value={scenario}
                    onChange={(e) => setScenario(e.target.value as Scenario)}
                  >
                    <option value="iid_normal">independent, normal</option>
                    <option value="iid_t5">independent, fat-tailed (Student-t, 5 df)</option>
                    <option value="ar1">autocorrelated (AR(1), φ = 0.3)</option>
                  </select>
                </label>
              </Setting>
              <Setting
                name="sharpe"
                plain="Return for each unit of risk. The page knows it, because it invents the series."
              >
                <label>
                  True Sharpe ratio per period <span className="unit">(−0.2 to 0.5)</span>{" "}
                  <input value={sharpe} onChange={(e) => setSharpe(e.target.value)} />
                </label>
              </Setting>
              <Setting name="n" letter="n" plain="How many days each series has.">
                <label>
                  Returns per series <span className="sr-only">n</span>{" "}
                  <span className="unit">(50 to 2,000)</span>{" "}
                  <input type="number" value={n} onChange={(e) => setN(e.target.value)} />
                </label>
              </Setting>
              <Setting name="simulated" plain="How many series the page invents.">
                <label>
                  Simulated series <span className="unit">(100 to 5,000)</span>{" "}
                  <input type="number" value={reps} onChange={(e) => setReps(e.target.value)} />
                </label>
              </Setting>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={withBootstrap}
                  onChange={(e) => setWithBootstrap(e.target.checked)}
                />
                also the stationary bootstrap (slower)
              </label>
              {withBootstrap && (
                <Setting name="bootReps" plain="How many times each series is reshuffled.">
                  <label>
                    Bootstrap resamples per series <span className="unit">(100 to 1,000)</span>{" "}
                    <input
                      type="number"
                      value={bootReps}
                      onChange={(e) => setBootReps(e.target.value)}
                    />
                  </label>
                </Setting>
              )}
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
          <div className={stale ? "stale" : undefined} data-testid="sharpe-coverage-result">
            {stale && (
              <p className="note" role="status">
                The settings have changed since this simulation: run it again.
              </p>
            )}
            <IntervalScene
              key={result.metadata.run_id}
              tracks={result.first_intervals}
              names={ROW_NAMES}
              start="lo"
              yTitle="Sharpe ratio per period"
              truth="the true Sharpe ratio"
            />
            <CoverageChart
              rows={result.rows.map((r) => ({
                name: ROW_NAMES[r.row] ?? r.row,
                coverage: r.coverage,
                low: r.band_low,
                high: r.band_high,
              }))}
              promised={0.95}
            />
            <BenchDetails checks={result.checks}>
              <div className="table-scroll">
                <table data-testid="sharpe-coverage-table">
                  <caption>Observed coverage of 95% intervals for the Sharpe ratio</caption>
                  <thead>
                    <tr>
                      <th scope="col">Interval</th>
                      <th scope="col">Contained the truth</th>
                      <th scope="col">Coverage (observed)</th>
                      <th scope="col">Large-n limit</th>
                      <th scope="col">Limit, where derived</th>
                      <th scope="col">99.9% band around 95%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.row}>
                        <th scope="row">
                          {ROW_NAMES[r.row] ?? r.row} ({r.label})
                        </th>
                        <td>
                          {r.hits.toLocaleString("en-GB")} of{" "}
                          {result.replications.toLocaleString("en-GB")}
                        </td>
                        <td>{pct(r.coverage)}</td>
                        <td>{r.limit_note}</td>
                        <td>{r.limit === null || r.limit === undefined ? "—" : pct(r.limit)}</td>
                        <td>
                          {r.band_low === null || r.band_high === null
                            ? "— (95% is not the limit here)"
                            : `${pct(r.band_low)} to ${pct(r.band_high)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="note">
                No row has an exact coverage for a finite n: the band shows where 95% would land by
                chance, and only the large-n limit is derived. A miss at small n is expected, not an
                error.
              </p>
              <CsvDownloads response={result} />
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
