"use client";

import type { Annotations, Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { AdAsResponse, ModelResponse } from "@/lib/api/client";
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

const SUB = ["₁", "₂", "₃"];

/**
 * AD₁, SRAS₁ and so on, written on the lines. Two periods with the same curve share one label.
 * They go on the side of the graph the economy didn't move to, each at the point along its line
 * that is furthest from the labels already there, so they stay apart on a phone too.
 */
function planeLabels(result: AdAsResponse): Partial<Annotations>[] {
  const { periods, output_gap, price, ad_position, sras_position } = result;
  const { eta = 1, kappa = 0.5 } = result.parameters;
  const widest = output_gap.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
  const xMax = Math.max(1, Math.abs(widest)) * 1.2;
  const side = widest > 0 ? -1 : 1;
  const top = Math.max(1, ...[...price, ...ad_position, ...sras_position].map(Math.abs)) * 1.2;
  const label = (text: string, color: string, x: number, y: number): Partial<Annotations> => ({
    text: `<b>${text}</b>`,
    x,
    y,
    showarrow: false,
    font: { size: 13, color },
    bgcolor: "var(--surface)",
    borderpad: 1,
  });
  // About the size of a label on a phone, as a share of half the graph.
  type Spot = [number, number];
  const apart = (a: Spot, b: Spot) =>
    Math.max(Math.abs(a[0] - b[0]) / (0.7 * xMax), Math.abs(a[1] - b[1]) / (0.2 * top));
  const placed: Spot[] = [[0, top]];
  const place = (y: number, slope: number) => {
    const room = (p: Spot) => Math.min(...placed.map((q) => apart(p, q)));
    const spots = [0.75, 0.65, 0.55, 0.45, 0.35].map((s): Spot => {
      const x = side * s * xMax;
      return [x, y + slope * x];
    });
    const best = spots.reduce((a, b) => (room(b) > room(a) ? b : a));
    placed.push(best);
    return best;
  };
  const curves = (name: string, color: string, at: readonly number[], slope: number) => {
    const names = new Map<number, string>();
    planePeriods(result).forEach((t, k) => {
      const y = at[periods.indexOf(t)] ?? 0;
      const same = [...names.keys()].find((o) => Math.abs(o - y) < 0.01 * top) ?? y;
      const own = `${name}${SUB[k]}`;
      names.set(same, names.has(same) ? `${names.get(same)}, ${own}` : own);
    });
    return [...names].map(([y, text]) => {
      const [px, py] = place(y, slope);
      return label(text, color, px, py);
    });
  };
  return [
    label("LRAS", BASELINE, 0, top),
    ...curves("AD", AD, ad_position, -1 / eta),
    ...curves("SRAS", SRAS, sras_position, kappa),
  ];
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
    const drawn = planePeriods(result);
    const curves: Data[] = drawn.flatMap((t, k) => {
      // The last period is solid; the earlier ones are dashed, the first with the shortest dashes.
      const dash = (["solid", "dash", "dot"] as const)[drawn.length - 1 - k] ?? "dot";
      const i = periods.indexOf(t);
      const ad = ad_position[i] ?? 0;
      const sr = sras_position[i] ?? 0;
      return [
        {
          ...lines(
            xs,
            xs.map((x) => ad - x / eta),
          ),
          name: `AD${SUB[k]} (period ${t})`,
          line: { color: AD, dash },
          showlegend: false,
        },
        {
          ...lines(
            xs,
            xs.map((x) => sr + kappa * x),
          ),
          name: `SRAS${SUB[k]} (period ${t})`,
          line: { color: SRAS, dash },
          showlegend: false,
        },
      ];
    });
    return [
      {
        ...lines([0, 0], [-yMax, yMax]),
        name: "LRAS (x = 0)",
        line: { color: BASELINE },
        showlegend: false,
      },
      ...curves,
      {
        ...lines(output_gap, price),
        mode: "lines+markers",
        name: "Where the economy went",
        line: { color: SCENARIO },
        marker: { size: 4 },
        showlegend: true,
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const xaxis = { title: { text: "Period" } };
  const drawnAt = planePeriods(result);
  return (
    <>
      <GraphTabs>
        <Graph name="Output gap">
          <PlotlyChart
            follow={followTime}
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
            follow={followTime}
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
            follow={followTime}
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
              annotations: planeLabels(result),
            }}
          />
        </Graph>
      </GraphTabs>
      <p className="note">
        Both lines start at 0: output at its normal level (potential), prices unchanged. The dashed
        line is the long-run price change Δp*, 0 when every shock is temporary. In the AD-AS diagram
        {drawnAt.length === 1
          ? ` the curves are drawn for the last period, ${drawnAt[0]}.`
          : ` the numbers on the curves are periods: ${drawnAt
              .map((t, k) => `${SUB[k]} is period ${t}`)
              .join(", ")}. A shock moves a curve, and the economy sits where AD and SRAS cross.`}
      </p>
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
      <p className="note">
        <Maths text={result.method_note} />
      </p>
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
