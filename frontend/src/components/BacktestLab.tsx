"use client";

import type { Data } from "plotly.js";
import { useMemo, useRef, useState } from "react";

import {
  type BacktestRequest,
  type BacktestResponse,
  runBacktest,
  type SampleId,
} from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { guessDate, guessNumber } from "@/lib/quant/guess";
import { reopenedColumns } from "@/lib/quant/reopen";
import { BACKTEST_LESSON } from "@/lib/lessons/labQuant";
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

type Kind = BacktestRequest["strategy"]["kind"];
type Direction = NonNullable<BacktestRequest["direction"]>;
type Metrics = BacktestResponse["strategy"];

const KINDS: [Kind, string][] = [
  ["buy_and_hold", "buy and hold (always long: the benchmark itself)"],
  ["ma_crossover", "moving-average crossover (long when the fast average is above the slow)"],
  ["momentum", "momentum (long when the price is above its level L periods ago)"],
  ["mean_reversion", "mean reversion (short when the price is k SDs above its average)"],
];

const MODELS = ["quant.backtest.run"] as const;
/** Reopened by the out-of-sample sections of the same page. */
export const num = (x: number | null | undefined) =>
  x === null || x === undefined ? "—" : formatSig(x);
export const pct = (x: number | null | undefined) =>
  x === null || x === undefined ? "—" : `${(x * 100).toFixed(2)}%`;

/** Plain-language break-even cost for one metrics row. */
export function breakEven(m: Metrics): string {
  switch (m.break_even_status) {
    case "value":
      return `${num(m.break_even_bps)} bps`;
    case "no_trades":
      return "no trades in the span";
    case "loses_before_costs":
      return "loses before costs (no cost makes it break even)";
    case "above_range":
      return "above 500 bps";
    case "ruined":
      return "not defined (ruined)";
  }
}

/** The strategy as the request needs it, or a message saying what to fix. */
export function strategyFrom(
  kind: Kind,
  a: string,
  b: string,
  entry: string,
): BacktestRequest["strategy"] | string {
  if (kind === "buy_and_hold") return { kind };
  if (kind === "momentum") {
    const lookback = parseBounded(a, 1, 1000);
    if (lookback === null || lookback === "bad")
      return "The lookback is a whole number from 1 to 1,000.";
    return { kind, lookback };
  }
  if (kind === "ma_crossover") {
    const fast = parseBounded(a, 2, 999);
    const slow = parseBounded(b, 3, 1000);
    if (fast === null || fast === "bad") return "The fast window is a whole number from 2 to 999.";
    if (slow === null || slow === "bad")
      return "The slow window is a whole number from 3 to 1,000.";
    if (fast >= slow) return "The fast window must be shorter than the slow window.";
    return { kind, fast, slow };
  }
  const window = parseBounded(a, 5, 1000);
  const k = Number(entry);
  if (window === null || window === "bad") return "The window is a whole number from 5 to 1,000.";
  if (entry.trim() === "" || !Number.isFinite(k) || k < 0.25 || k > 5)
    return "The entry threshold is a number from 0.25 to 5 (in standard deviations).";
  return { kind, window, entry: k };
}

function MetricsTable({ result }: { result: BacktestResponse }) {
  const rows: [string, (m: Metrics) => string][] = [
    ["Total return", (m) => pct(m.total_return)],
    ["Annual return (geometric)", (m) => pct(m.annual_return)],
    ["Volatility, per year", (m) => pct(m.volatility)],
    ["Sharpe ratio (risk-free rate 0)", (m) => num(m.sharpe)],
    ["Largest drawdown", (m) => pct(m.max_drawdown)],
    ["Units traded per year", (m) => num(m.turnover)],
    ["Share of periods holding a position", (m) => pct(m.exposure)],
    ["Hit rate (held periods that gained)", (m) => pct(m.hit_rate)],
    ["Trades", (m) => String(m.trades)],
    ["Break-even cost", breakEven],
  ];
  return (
    <div className="table-scroll">
      <table data-testid="backtest-metrics">
        <caption>
          Over {result.resolved.periods.toLocaleString("en-GB")} periods,{" "}
          {result.resolved.periods_per_year} a year (
          {result.resolved.periods_per_year_source === "given"
            ? "as given"
            : "suggested from the dates"}
          ). Point estimates from one path; the out-of-sample page adds intervals.
        </caption>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">Strategy</th>
            <th scope="col">Buy and hold</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, f]) => (
            <tr key={label}>
              <th scope="row">
                <Maths text={label} />
              </th>
              <td>{f(result.strategy)}</td>
              <td>{f(result.benchmark)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Charts({ result }: { result: Pick<BacktestResponse, "plot"> }) {
  const p = result.plot;
  const x = p.dates ?? p.positions;
  const equity = useMemo<Data[]>(
    () => [
      { type: "scatter", mode: "lines", name: "The rule", x, y: p.equity } as Data,
      {
        type: "scatter",
        mode: "lines",
        name: "Simply holding",
        x,
        y: p.benchmark,
        line: { dash: "dot" },
      } as Data,
    ],
    [p, x],
  );
  const lower = useMemo<Data[]>(
    () => [
      {
        type: "scatter",
        mode: "lines",
        name: "Fall from the peak",
        x,
        y: p.drawdown.map((d) => -d),
        fill: "tozeroy",
      } as Data,
      {
        type: "scatter",
        mode: "lines",
        name: "Position held (right axis)",
        x,
        y: p.position,
        yaxis: "y2",
        line: { shape: "hv", width: 1 },
      } as Data,
    ],
    [p, x],
  );
  const xTitle = p.dates ? "Date" : "Position in the series";
  return (
    <GraphTabs>
      <Graph name="Equity">
        <PlotlyChart
          title="Equity (1 at the start of the span)"
          data={equity}
          layout={{
            xaxis: { title: { text: xTitle } },
            yaxis: { title: { text: "Equity (starts at 1)" } },
          }}
        />
      </Graph>
      <Graph name="Drawdown and position">
        <PlotlyChart
          title="Strategy drawdown and position"
          data={lower}
          layout={{
            xaxis: { title: { text: xTitle } },
            yaxis: { title: { text: "Drawdown (fall from the peak)" }, tickformat: ".0%" },
            yaxis2: {
              title: { text: "Position held" },
              overlaying: "y",
              side: "right",
              range: [-1.2, 1.2],
              tickvals: [-1, 0, 1],
            },
          }}
        />
      </Graph>
    </GraphTabs>
  );
}

export function BacktestLab() {
  const { dataset, recipe } = useQuantData();
  const columns = useColumns();
  const [column, setColumn] = useState("");
  const [timeColumn, setTimeColumn] = useState("");
  const [kind, setKind] = useState<Kind>("momentum");
  const [a, setA] = useState("20");
  const [b, setB] = useState("50");
  const [entry, setEntry] = useState("1.5");
  const [direction, setDirection] = useState<Direction>("long_only");
  const [costText, setCostText] = useState("10");
  const [qText, setQText] = useState("");
  const [save, setSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BacktestResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const reopened = useReopenedRun(
    MODELS,
    (run) => {
      const inputs = run.inputs as {
        strategy: BacktestRequest["strategy"];
        direction: Direction;
        cost_bps: number;
        periods_per_year: number | null;
        column: number;
        time_column: number | null;
      };
      const st = inputs.strategy;
      setKind(st.kind);
      if (st.kind === "momentum") setA(String(st.lookback));
      if (st.kind === "ma_crossover") {
        setA(String(st.fast));
        setB(String(st.slow));
      }
      if (st.kind === "mean_reversion") {
        setA(String(st.window));
        setEntry(String(st.entry));
      }
      setDirection(inputs.direction);
      setCostText(String(inputs.cost_bps));
      setQText(inputs.periods_per_year === null ? "" : String(inputs.periods_per_year));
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
      direction: [direction, setDirection],
      costText: [costText, setCostText],
      qText: [qText, setQText],
    },
  );

  const strategy = strategyFrom(kind, a, b, entry);
  const cost = Number(costText);
  const q = parseBounded(qText, 1, 100000);
  const key = JSON.stringify([
    dataset?.sha256,
    dataset?.options,
    recipe,
    column.trim(),
    timeColumn.trim(),
    strategy,
    direction,
    costText,
    q,
  ]);
  const [error, setError] = useRefusal(key);
  const fill = () => {
    setColumn("price");
    setTimeColumn("date");
  };
  const start = useStartingSample("momentum_prices", fill);
  useStartingRun("quant.backtest.run", key, setResult, setResultKey, start.started);
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: BACKTEST_LESSON,
    defaults: {
      data: "momentum_prices",
      kind: "momentum",
      a: "20",
      direction: "long_only",
      cost: "10",
      q: "",
    },
    values: { data: table.data, kind, a, direction, cost: costText, q: qText },
    fill: async (v) => {
      await table.open(v.data as SampleId);
      fill();
      setKind(v.kind as Kind);
      setA(v.a!);
      setDirection(v.direction as Direction);
      setCostText(v.cost!);
      setQText(v.q!);
    },
    result,
    stale,
  });
  const problem =
    column.trim() === ""
      ? "Choose the price column."
      : typeof strategy === "string"
        ? strategy
        : costText.trim() === "" || !Number.isFinite(cost) || cost < 0 || cost > 500
          ? "The cost is a number of basis points from 0 to 500."
          : q === "bad"
            ? "Periods per year is a whole number from 1 to 100,000 (or empty to suggest it)."
            : q === null && timeColumn.trim() === ""
              ? "Without a date column, give the periods per year (252 for trading days)."
              : null;

  async function run() {
    if (!dataset || problem || typeof strategy === "string" || q === "bad") return;
    const id = ++latest.current;
    const requestKey = key;
    setBusy(true);
    setError(null);
    try {
      const out = await runBacktest({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        column: column.trim(),
        time_column: timeColumn.trim() === "" ? null : timeColumn.trim(),
        strategy,
        direction,
        cost_bps: cost,
        periods_per_year: q,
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

  const reopenedNotes = (
    <>
      {reopened.note && (
        <p className="note" role="status" data-testid="backtest-reopened">
          {reopened.note}
        </p>
      )}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
    </>
  );

  const picker = (
    <DatasetPicker
      testId="backtest-dataset"
      doing="Backtesting"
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

  if (!dataset || start.waiting) {
    return (
      <>
        {reopenedNotes}
        <div className="card">
          <NeedsData
            waiting={start.waiting}
            testId="backtest-needs-profile"
            sample="momentum_prices"
            title="Prices with momentum"
            onUse={fill}
          >
            {picker}
          </NeedsData>
        </div>
      </>
    );
  }
  return (
    <section aria-labelledby="backtest-heading">
      <h2 id="backtest-heading" className="sr-only">
        Backtest a rule
      </h2>
      {reopenedNotes}
      <Bench
        lesson={lesson}
        tryThis={TRY_THIS.backtest}
        run={result}
        stale={stale}
        empty="Choose the price column, then run the rule. Its path beside buying and holding appears here."
        action={
          <button type="button" onClick={() => void run()} disabled={busy || problem !== null}>
            {busy ? "Running…" : "Run the backtest"}
          </button>
        }
        problem={column !== "" ? problem : null}
        error={error}
        controls={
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
                <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                  {KINDS.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </Setting>
            {kind === "momentum" && (
              <Setting name="a" letter="L" plain="How far back the rule compares today’s price.">
                <label>
                  Lookback L, periods
                  <input value={a} onChange={(e) => setA(e.target.value)} inputMode="numeric" />
                </label>
              </Setting>
            )}
            {kind === "ma_crossover" && (
              <>
                <Setting name="a" plain="The average that follows the price closely.">
                  <label>
                    Fast window, periods
                    <input value={a} onChange={(e) => setA(e.target.value)} inputMode="numeric" />
                  </label>
                </Setting>
                <Setting name="b" plain="The average that hardly moves.">
                  <label>
                    Slow window, periods
                    <input value={b} onChange={(e) => setB(e.target.value)} inputMode="numeric" />
                  </label>
                </Setting>
              </>
            )}
            {kind === "mean_reversion" && (
              <>
                <Setting name="a" plain="How many days the normal price is worked out from.">
                  <label>
                    Window, periods
                    <input value={a} onChange={(e) => setA(e.target.value)} inputMode="numeric" />
                  </label>
                </Setting>
                <Setting
                  name="entry"
                  letter="k"
                  plain="How far from normal the price must be before the rule buys."
                >
                  <label>
                    Entry threshold k, standard deviations
                    <input
                      value={entry}
                      onChange={(e) => setEntry(e.target.value)}
                      inputMode="decimal"
                    />
                  </label>
                </Setting>
              </>
            )}
            {kind !== "buy_and_hold" && (
              <fieldset>
                <legend>Direction</legend>
                <label className="checkbox">
                  <input
                    type="radio"
                    name="direction"
                    checked={direction === "long_only"}
                    onChange={() => setDirection("long_only")}
                  />
                  long only (a short signal means holding nothing)
                </label>
                <label className="checkbox">
                  <input
                    type="radio"
                    name="direction"
                    checked={direction === "long_short"}
                    onChange={() => setDirection("long_short")}
                  />
                  long and short (a short can lose everything if the price doubles)
                </label>
              </fieldset>
            )}
            <Setting name="cost" plain="What you pay each time you buy or sell.">
              <label>
                Cost per unit traded, basis points <span className="unit">(10 bps = 0.1%)</span>{" "}
                <input
                  value={costText}
                  onChange={(e) => setCostText(e.target.value)}
                  inputMode="decimal"
                />
              </label>
            </Setting>
            <Setting name="q" plain="How many rows make one year.">
              <label>
                Periods per year{" "}
                <span className="unit">
                  (empty = suggested from the dates: 252 for trading days)
                </span>{" "}
                <input
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  inputMode="numeric"
                />
              </label>
            </Setting>
            <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
            <p className="note">
              Timing: a rule decides at a close using prices up to that close, and trades at the
              next close. Costs are paid from equity when a trade happens.
            </p>
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="backtest-result">
            {stale && (
              <p className="note" role="status">
                The choices, the recipe or the dataset have changed since this run: run it again.
              </p>
            )}
            {result.ruined && (
              <p className="api-error" role="status" data-testid="backtest-ruined">
                Ruined at row {result.ruined.source_row}
                {result.ruined.date ? ` (${result.ruined.date})` : ""}: the short position lost
                everything.
              </p>
            )}
            <Charts result={result} />
            {result.notes.length > 0 && (
              <ul data-testid="backtest-notes">
                {result.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
            <BenchDetails checks={result.checks}>
              <MetricsTable result={result} />
              <p className="note">
                The Sharpe ratio and the volatility are scaled to a year by{" "}
                <Maths text={`√${result.resolved.periods_per_year}`} />, which assumes the period
                returns are uncorrelated. A break-even cost is the cost at which the average net
                return, and so the Sharpe ratio, is exactly zero.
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
    </section>
  );
}
