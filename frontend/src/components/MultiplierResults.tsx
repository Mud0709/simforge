"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { ModelResponse, MultiplierResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { overlayFor, referenceTraces } from "@/lib/reference/overlay";
import { followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
import { IllustrativeNote } from "./IllustrativeNote";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";

const BASELINE = "#64748b";
const SCENARIO = "#ea580c";
const DEVIATION = "#2563eb";

type Props = { result: MultiplierResponse };

function MultiplierChartsView({
  result,
  reference = null,
  previous = null,
}: Props & { reference?: ModelResponse | null; previous?: ModelResponse | null }) {
  const { periods, baseline, scenario, deviation, rounds } = result;
  const longRun = result.summary.long_run_deviation;
  const overlay = useMemo(
    () => overlayFor(reference, "economy.multiplier", previous),
    [reference, previous],
  );
  const both = (key: "output" | "budget_balance"): Data[] => [
    {
      x: periods,
      y: baseline[key],
      name: "Without the change",
      mode: "lines",
      line: { color: BASELINE },
    },
    {
      x: periods,
      y: scenario[key],
      name: "With the change",
      mode: "lines",
      line: { color: SCENARIO },
    },
  ];

  const output = useMemo<Data[]>(
    () => [...referenceTraces(overlay.output), ...both("output")],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, overlay],
  );
  const deviationTraces = useMemo<Data[]>(
    () => [
      ...referenceTraces(overlay.deviation),
      {
        x: periods,
        y: deviation,
        name: "Change in output",
        mode: "lines",
        line: { color: DEVIATION },
      },
      ...(longRun === null
        ? []
        : [
            {
              x: [periods[0] ?? 0, periods[periods.length - 1] ?? 0],
              y: [longRun, longRun],
              name: "Where it settles (ΔY*)",
              mode: "lines" as const,
              line: { color: DEVIATION, dash: "dash" as const, width: 1.5 },
            },
          ]),
    ],
    [periods, deviation, longRun, overlay],
  );
  const budget = useMemo<Data[]>(
    () => [...referenceTraces(overlay.budget_balance), ...both("budget_balance")],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, overlay],
  );
  const bars = useMemo<Data[]>(
    () => [
      {
        type: "bar",
        x: rounds.map((_, j) => j),
        y: rounds,
        name: "Round",
        marker: { color: SCENARIO },
      },
    ],
    [rounds],
  );

  const xaxis = { title: { text: "Period" } };
  return (
    <>
      <GraphTabs>
        <Graph name="Output">
          <PlotlyChart
            follow={followTime}
            title="Output Y: with and without the change"
            data={output}
            slide={{ "With the change": { x: periods, y: baseline.output } }}
            layout={{ xaxis, yaxis: { title: { text: "Output (model units per period)" } } }}
          />
          <p className="note">Output is also everyone&apos;s income in that period.</p>
        </Graph>
        <Graph name="Change in output">
          <PlotlyChart
            follow={followTime}
            title="Change in output ΔY"
            data={deviationTraces}
            layout={{
              xaxis,
              yaxis: { title: { text: "Change in output (model units per period)" } },
            }}
          />
          <p className="note">
            Output with the change minus output without it.
            {longRun !== null && " The dashed line is where it settles in the long run."}
          </p>
        </Graph>
        {rounds.length > 0 && (
          <Graph name="Rounds of spending">
            <PlotlyChart
              title="Rounds of spending"
              data={bars}
              layout={{
                xaxis: { title: { text: "Round (0 = the first spending)" } },
                yaxis: { title: { text: "Extra spending in the round (model units)" } },
              }}
            />
            <p className="note">
              Each bar is the one before it times b, the share of extra income that is spent again
              at home. These are the first shock&apos;s rounds.
            </p>
          </Graph>
        )}
        <Graph name="Budget">
          <PlotlyChart
            follow={followTime}
            title="Budget balance"
            data={budget}
            slide={{ "With the change": { x: periods, y: baseline.budget_balance } }}
            layout={{
              xaxis,
              yaxis: { title: { text: "Budget balance (positive = surplus)" } },
            }}
          />
        </Graph>
      </GraphTabs>
    </>
  );
}

/** One summary line: a number as 6 significant figures, null as a dash. */
function Stat({ label, id, value }: { label: string; id: string; value: number | null }) {
  return (
    <div>
      <dt>
        <Maths text={label} />
      </dt>
      <dd data-testid={`summary-${id}`}>{value === null ? "—" : formatSig(value)}</dd>
    </div>
  );
}

export function MultiplierSummary({ result }: Props) {
  const s = result.summary;
  return (
    <>
      <IllustrativeNote note={result.illustrative_note} />
      <dl className="stats">
        <Stat label="Multiplier k = 1/(1 − b), formula" id="multiplier" value={s.multiplier} />
        <Stat
          label="Tax multiplier −c/(1 − b), formula"
          id="tax-multiplier"
          value={s.tax_multiplier}
        />
        <Stat
          label="Long-run ΔY* (permanent shocks), formula"
          id="long-run"
          value={s.long_run_deviation}
        />
        <Stat label="Impact multiplier, first shock" id="impact" value={s.impact_multiplier} />
        <Stat
          label="Cumulative multiplier ΣΔY/ΣΔG"
          id="cumulative"
          value={s.cumulative_multiplier}
        />
        <Stat label="Final ΔY at the horizon, numerical" id="final" value={s.final_deviation} />
      </dl>
      <p className="note">
        Output without the change: Y* = {formatSig(result.steady_state_output)} model units per
        period. The multiplier and ΔY* are closed forms of the inputs; the rest come from the
        period-by-period recurrence.
      </p>
      <CsvDownloads response={result} />
    </>
  );
}

export function MultiplierAssumptions({ result }: Props) {
  return (
    <>
      <EquationsList equations={result.equations} />
      <AssumptionsList assumptions={result.assumptions} />
      <h3>How it is computed</h3>
      <p className="note">
        <Maths text={result.method_note} />
      </p>
    </>
  );
}

export function MultiplierValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <p className="note">
        These checks describe this run only. The mathematical guarantees are proved in
        SCIENTIFIC_VALIDATION.md and tested separately.
      </p>
    </>
  );
}

/** Memoised: the charts redraw only when the result changes, not on every keystroke. */
export const MultiplierCharts = memo(MultiplierChartsView);
