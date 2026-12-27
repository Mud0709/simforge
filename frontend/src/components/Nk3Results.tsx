"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { ModelResponse, Nk3Response } from "@/lib/api/client";
import { zigzags } from "@/lib/economy/zigzag";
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
const STABLE = "#16a34a";

/** Lines slide from the last run, so it is clear what a setting did. */
const BETWEEN_RUNS = {};

/** Why the lines swing: E1, spending follows the interest rate of the period before. */
const ZIGZAG =
  "The zigzag is a delay. Spending reacts to last period's interest rate, so when output is high " +
  "the bank raises the rate, spending drops one period later, the bank eases, and spending comes back.";

type Props = { result: Nk3Response };

const lines = (x: number[], y: number[]) => ({ x, y, mode: "lines" as const });

function Nk3ChartsView({
  result,
  reference = null,
  previous = null,
}: Props & { reference?: ModelResponse | null; previous?: ModelResponse | null }) {
  const { periods, summary } = result;
  const { a = 1, kappa = 0.5, phi_pi = 0.5, phi_x = 0.5 } = result.parameters; // always present
  const overlay = useMemo(
    () => overlayFor(reference, "economy.nk3", previous),
    [reference, previous],
  );

  const series = useMemo(() => {
    const flat = (y: number, name: string): Data => ({
      ...lines(
        periods,
        periods.map(() => y),
      ),
      name,
      line: { color: SCENARIO, dash: "dash", width: 1.5 },
    });
    // The zero baseline is not sent by the API (plan D7); it is drawn here.
    const chart = (
      key: "output_gap" | "inflation_gap" | "rate_gap" | "unemployment_gap",
      name: string,
      y: number[],
      extra: Data[] = [],
    ): Data[] => [
      ...referenceTraces(overlay[key]),
      {
        ...lines(
          periods,
          periods.map(() => 0),
        ),
        name: "Without the shock",
        line: { color: BASELINE },
      },
      { ...lines(periods, y), name, line: { color: SCENARIO } },
      ...extra,
    ];
    return {
      output_gap: chart("output_gap", "With the shock", result.output_gap),
      inflation_gap: chart("inflation_gap", "With the shock", result.inflation_gap, [
        flat(summary.steady_state_inflation_gap, "Where it settles (π̃*)"),
      ]),
      rate_gap: chart("rate_gap", "With the shock", result.rate_gap, [
        flat(summary.steady_state_rate_gap, "Where it settles (r̃*)"),
      ]),
      unemployment_gap: chart("unemployment_gap", "With the shock", result.unemployment_gap),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, overlay]);

  // The stable region 0 < κaφ_π < 2(1 - aφ_x), aφ_x >= 0, in the plane (aφ_x, κaφ_π).
  const triangle = useMemo<Data[]>(
    () => [
      {
        x: [0, 1, 0, 0],
        y: [0, 0, 2, 0],
        mode: "lines",
        fill: "toself",
        name: "Stable region",
        line: { color: STABLE },
      },
      {
        x: [a * phi_x],
        y: [kappa * a * phi_pi],
        mode: "markers",
        name: "Your settings",
        marker: { color: SCENARIO, size: 10 },
      },
    ],
    [a, kappa, phi_pi, phi_x],
  );

  const xaxis = { title: { text: "Period" } };
  const swings = useMemo(() => zigzags(result.output_gap), [result]);
  const gap = (
    name: string,
    title: string,
    unit: string,
    key: keyof typeof series,
    settles?: number,
  ) => (
    <Graph name={name}>
      <PlotlyChart
        follow={followTime}
        title={title}
        data={series[key]}
        slide={BETWEEN_RUNS}
        layout={{ xaxis, yaxis: { title: { text: unit } } }}
      />
      <p className="note">
        0 is where it would be without the shock.
        {settles !== undefined &&
          ` The dashed line is where it settles${settles === 0 ? ": back at 0" : ""}.`}
        {swings && ` ${ZIGZAG}`}
      </p>
    </Graph>
  );
  return (
    <>
      <GraphTabs>
        {gap(
          "Output gap",
          "Output gap x",
          "Output gap (log points, about % if small)",
          "output_gap",
        )}
        {gap(
          "Inflation",
          "Inflation gap π̃",
          "Inflation gap (percentage points per period)",
          "inflation_gap",
          summary.steady_state_inflation_gap,
        )}
        {gap(
          "Real rate",
          "Real-rate gap r̃",
          "Real-rate gap (percentage points per period)",
          "rate_gap",
          summary.steady_state_rate_gap,
        )}
        {gap(
          "Unemployment",
          "Unemployment gap ũ",
          "Unemployment gap (percentage points)",
          "unemployment_gap",
        )}
        <Graph name="Stability">
          <PlotlyChart
            title="Stability triangle"
            data={triangle}
            layout={{
              xaxis: { title: { text: "Reaction to output, a·φ_x" } },
              yaxis: { title: { text: "Reaction to inflation, κ·a·φ_π" } },
            }}
          />
          <p className="note">
            The economy settles down after a shock when your settings lie inside the triangle.
          </p>
        </Graph>
      </GraphTabs>
    </>
  );
}

/** One summary line: a number as 6 significant figures. */
function Stat({ label, id, value }: { label: string; id: string; value: number }) {
  return (
    <div>
      <dt>
        <Maths text={label} />
      </dt>
      <dd data-testid={`summary-${id}`}>{formatSig(value)}</dd>
    </div>
  );
}

export function Nk3Summary({ result }: Props) {
  const s = result.summary;
  const permanent = result.shocks.some((k) => k.profile.persistence === 1);
  const mechanism = "a property of the mechanism, not of this run's shocks";
  return (
    <>
      <IllustrativeNote note={result.illustrative_note} />
      <dl className="stats">
        <Stat
          label={`Eigenvalue λ₁, formula (${mechanism})`}
          id="eigenvalue-1"
          value={s.eigenvalues[0] ?? 0}
        />
        <Stat
          label={`Eigenvalue λ₂, formula (${mechanism})`}
          id="eigenvalue-2"
          value={s.eigenvalues[1] ?? 0}
        />
        <Stat
          label={`Spectral radius max|λ|, formula (${mechanism})`}
          id="spectral-radius"
          value={s.spectral_radius}
        />
        <Stat
          label="Stability margin 2(1 − a·φ_x) − κ·a·φ_π, formula"
          id="stability-margin"
          value={s.stability_margin}
        />
        <div>
          <dt>Alternating (overshooting) mode, formula</dt>
          <dd data-testid="summary-alternating">{s.alternating_mode ? "yes" : "no"}</dd>
        </div>
        <Stat
          label="Long-run inflation gap π̃*, formula"
          id="steady-inflation"
          value={s.steady_state_inflation_gap}
        />
        <Stat
          label="Long-run real-rate gap r̃*, formula"
          id="steady-rate"
          value={s.steady_state_rate_gap}
        />
        <Stat
          label="Final output gap x_H, numerical"
          id="final-output"
          value={s.final_output_gap}
        />
        <Stat
          label="Final inflation gap π̃_H, numerical"
          id="final-inflation"
          value={s.final_inflation_gap}
        />
        <Stat label="Final real-rate gap r̃_H, numerical" id="final-rate" value={s.final_rate_gap} />
        <Stat
          label="Final unemployment gap ũ_H, numerical"
          id="final-unemployment"
          value={s.final_unemployment_gap}
        />
      </dl>
      {!permanent && <p className="note">All shocks temporary: the long-run gaps are 0.</p>}
      <CsvDownloads response={result} />
    </>
  );
}

export function Nk3Assumptions({ result }: Props) {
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

export function Nk3Validation({ result }: Props) {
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
export const Nk3Charts = memo(Nk3ChartsView);
