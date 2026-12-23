"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { AdAsResponse, ModelResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { overlayFor, referenceTraces } from "@/lib/reference/overlay";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
import { IllustrativeNote } from "./IllustrativeNote";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";

const BASELINE = "#64748b";
const SCENARIO = "#ea580c";
const AD = "#2563eb";
const SRAS = "#16a34a";

/** Lines slide from the last run, so it is clear what a setting did. */
const BETWEEN_RUNS = {};

type Props = { result: AdAsResponse };

const lines = (x: number[], y: number[]) => ({ x, y, mode: "lines" as const });

/** The periods the AD-AS plane draws: s_min - 1, s_min and H (H alone without a shock). */
function planePeriods(result: AdAsResponse): number[] {
  const horizon = result.periods[result.periods.length - 1] ?? 0;
  const starts = result.shocks.map((s) => s.profile.start_period);
  const wanted =
    starts.length > 0 ? [Math.min(...starts) - 1, Math.min(...starts), horizon] : [horizon];
  return [...new Set(wanted)].filter((t) => t >= 0 && t <= horizon).sort((a, b) => a - b);
}

function AdAsChartsView({
  result,
  reference = null,
  previous = null,
}: Props & { reference?: ModelResponse | null; previous?: ModelResponse | null }) {
  const { periods, output_gap, price, inflation, ad_position, sras_position } = result;
  const { eta = 1, kappa = 0.5 } = result.parameters; // always present in a response
  const star = result.summary.long_run_price_change;
  const overlay = useMemo(
    () => overlayFor(reference, "economy.ad_as", previous),
    [reference, previous],
  );
  const zeros = useMemo(() => periods.map(() => 0), [periods]);
  const baseline: Data = {
    ...lines(periods, zeros),
    name: "Without the shock",
    line: { color: BASELINE },
  };
  const scenario = (y: number[], name: string): Data => ({
    ...lines(periods, y),
    name,
    line: { color: SCENARIO },
  });

  const gapTraces = useMemo<Data[]>(
    () => [
      ...referenceTraces(overlay.output_gap),
      baseline,
      scenario(output_gap, "With the shock"),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, overlay],
  );
  const priceTraces = useMemo<Data[]>(
    () => [
      ...referenceTraces(overlay.price),
      baseline,
      scenario(price, "With the shock"),
      {
        ...lines([periods[0] ?? 0, periods[periods.length - 1] ?? 0], [star, star]),
        name: "Where prices settle (Δp*)",
        line: { color: SCENARIO, dash: "dash", width: 1.5 },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, overlay],
  );
  const inflationTraces = useMemo<Data[]>(
    () => [...referenceTraces(overlay.inflation), baseline, scenario(inflation, "With the shock")],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, overlay],
  );
  const plane = useMemo<Data[]>(() => {
    const xMax = Math.max(1, ...output_gap.map(Math.abs)) * 1.2;
    const xs = [-xMax, xMax];
    const prices = [0, ...price, ...ad_position, ...sras_position];
    const yMax = Math.max(1, ...prices.map(Math.abs)) * 1.2;
    const curves: Data[] = planePeriods(result).flatMap((t) => {
      const i = periods.indexOf(t);
      const ad = ad_position[i] ?? 0;
      const sr = sras_position[i] ?? 0;
      return [
        {
          ...lines(
            xs,
            xs.map((x) => ad - x / eta),
          ),
          name: `AD (period ${t})`,
          line: { color: AD },
        },
        {
          ...lines(
            xs,
            xs.map((x) => sr + kappa * x),
          ),
          name: `SRAS (period ${t})`,
          line: { color: SRAS },
        },
      ];
    });
    return [
      { ...lines([0, 0], [-yMax, yMax]), name: "LRAS (x = 0)", line: { color: BASELINE } },
      ...curves,
      {
        ...lines(output_gap, price),
        mode: "lines+markers",
        name: "Where the economy went",
        line: { color: SCENARIO },
        marker: { size: 4 },
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const xaxis = { title: { text: "Period" } };
  return (
    <>
      <GraphTabs>
        <Graph name="Output gap">
          <PlotlyChart
            title="Output gap x"
            data={gapTraces}
            slide={BETWEEN_RUNS}
            layout={{
              xaxis,
              yaxis: { title: { text: "Output gap (log points, about % if small)" } },
            }}
          />
        </Graph>
        <Graph name="Price level">
          <PlotlyChart
            title="Price level p"
            data={priceTraces}
            slide={BETWEEN_RUNS}
            layout={{
              xaxis,
              yaxis: { title: { text: "Price level (log points, about % if small)" } },
            }}
          />
        </Graph>
        <Graph name="Inflation">
          <PlotlyChart
            title="Inflation π"
            data={inflationTraces}
            slide={BETWEEN_RUNS}
            layout={{
              xaxis,
              yaxis: { title: { text: "Inflation (log points per period)" } },
            }}
          />
        </Graph>
        <Graph name="AD-AS diagram">
          <PlotlyChart
            title="AD-AS diagram"
            data={plane}
            layout={{
              xaxis: { title: { text: "Output gap (log points, about % if small)" } },
              yaxis: { title: { text: "Price level (log points, about % if small)" } },
            }}
          />
        </Graph>
      </GraphTabs>
      <p className="note">
        Both lines start at 0: output at its normal level (potential), prices unchanged. The dashed
        line is the long-run price change Δp*, 0 when every shock is temporary. In the AD-AS diagram
        the curves are drawn for the period before the first shock, the period it hits and the last
        period.
      </p>
    </>
  );
}

/** One summary line: a number as 6 significant figures, null as a dash. */
function Stat({ label, id, value }: { label: string; id: string; value: number | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-testid={`summary-${id}`}>{value === null ? "—" : formatSig(value)}</dd>
    </div>
  );
}

export function AdAsSummary({ result }: Props) {
  const s = result.summary;
  const permanent = result.shocks.some(
    (k) => k.profile.persistence === 1 && k.kind !== "cost_push",
  );
  return (
    <>
      <IllustrativeNote note={result.illustrative_note} />
      <dl className="stats">
        <Stat
          label="Convergence factor φ = 1/(1 + ηκ), formula (property of the adjustment mechanism)"
          id="convergence"
          value={s.convergence_factor}
        />
        <Stat
          label="Adjustment half-life ln 2 / ln(1 + ηκ), periods, formula (property of the adjustment mechanism)"
          id="half-life"
          value={s.adjustment_half_life}
        />
        <Stat
          label="Long-run price change Δp*, formula"
          id="long-run"
          value={s.long_run_price_change}
        />
        <Stat
          label="Impact output gap, first shock alone, formula"
          id="impact-gap"
          value={s.impact_output_gap}
        />
        <Stat
          label="Impact price change, first shock alone, formula"
          id="impact-price"
          value={s.impact_price_change}
        />
        <Stat label="Final output gap x_H, numerical" id="final-gap" value={s.final_output_gap} />
        <Stat
          label="Final price change p_H, numerical"
          id="final-price"
          value={s.final_price_change}
        />
      </dl>
      {!permanent && <p className="note">All shocks temporary: prices return to the start.</p>}
      <p className="note">
        φ and the half-life describe how fast expectations catch up, not this run&apos;s response,
        which decays at the slower of φ and the shocks&apos; persistence. Gaps and prices are in log
        points (about percent for small changes).
      </p>
      <CsvDownloads response={result} />
    </>
  );
}

export function AdAsAssumptions({ result }: Props) {
  return (
    <>
      <EquationsList equations={result.equations} />
      <AssumptionsList assumptions={result.assumptions} />
      <h3>How it is computed</h3>
      <p className="note">{result.method_note}</p>
    </>
  );
}

export function AdAsValidation({ result }: Props) {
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
export const AdAsCharts = memo(AdAsChartsView);
