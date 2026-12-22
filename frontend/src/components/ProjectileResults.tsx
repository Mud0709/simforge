"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { ErrorMetric, ModelResponse, ProjectileResponse } from "@/lib/api/client";
import { formatExp, formatSig } from "@/lib/format";
import { overlayFor, referenceTraces } from "@/lib/reference/overlay";
import { heightMarks, pathMarks } from "@/lib/workspace/flightMarks";
import { followPath, followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { AngleSweepPanel } from "./AngleSweepPanel";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";
import type { ReferenceRun } from "./useReferenceRun";

const ANALYTICAL = "#2563eb";
const NUMERICAL = "#ea580c";

type MetricKey = "flight_time" | "range" | "max_height" | "impact_speed";
const METRICS: { key: MetricKey; label: string; unit: string }[] = [
  { key: "flight_time", label: "Flight time", unit: "s" },
  { key: "range", label: "Range", unit: "m" },
  { key: "max_height", label: "Maximum height", unit: "m" },
  { key: "impact_speed", label: "Impact speed", unit: "m/s" },
];

function relError(e: ErrorMetric): string {
  return e.relative === null || e.relative === undefined ? "n/a" : formatExp(e.relative);
}

type Props = { result: ProjectileResponse };

/** Visualisation: the trajectory and the energy budget, over any reference run's (faded). */
function ProjectileChartsView({
  result,
  reference = null,
  previous = null,
}: Props & { reference?: ModelResponse | null; previous?: ModelResponse | null }) {
  const { numerical, series } = result;
  const overlay = useMemo(
    () => overlayFor(reference, "physics.projectile", previous),
    [reference, previous],
  );

  const trajectory = useMemo<Data[]>(
    () => [
      ...referenceTraces(overlay.trajectory),
      {
        x: series.x_analytical,
        y: series.y_analytical,
        name: "Analytical",
        mode: "lines",
        line: { color: ANALYTICAL, width: 2 },
      },
      {
        // Show every ~20th sample as a marker so both curves stay visible where they overlap.
        x: series.x_numerical.filter((_, i) => i % 20 === 0),
        y: series.y_numerical.filter((_, i) => i % 20 === 0),
        name: `Numerical (${numerical.method})`,
        mode: "markers",
        marker: { color: NUMERICAL, size: 7, symbol: "circle-open", line: { width: 2 } },
      },
    ],
    [series, numerical.method, overlay],
  );

  const flight = useMemo(
    () => ({
      t: series.t,
      x: series.x_analytical,
      y: series.y_analytical,
      maxHeight: result.analytical.max_height,
      range: result.analytical.range,
      flightTime: result.analytical.flight_time,
    }),
    [series, result],
  );
  const path = useMemo(() => [...trajectory, pathMarks(flight)], [trajectory, flight]);
  const height = useMemo<Data[]>(
    () => [
      {
        x: series.t,
        y: series.y_analytical,
        name: "Height (analytical)",
        mode: "lines",
        line: { color: ANALYTICAL, width: 2 },
      },
      heightMarks(flight),
    ],
    [series, flight],
  );

  const energy = useMemo<Data[]>(() => {
    const total = series.kinetic_energy.map(
      (ke, i) => ke + series.potential_energy[i]! + series.drag_work[i]!,
    );
    return [
      ...referenceTraces(overlay.energy),
      { x: series.t, y: series.kinetic_energy, name: "Kinetic", mode: "lines" },
      { x: series.t, y: series.potential_energy, name: "Potential", mode: "lines" },
      { x: series.t, y: series.drag_work, name: "Work against drag", mode: "lines" },
      {
        x: series.t,
        y: total,
        name: "KE + PE + W (conserved)",
        mode: "lines",
        line: { dash: "dash", color: "#64748b" },
      },
    ];
  }, [series, overlay]);

  return (
    <GraphTabs>
      <Graph name="Path">
        <PlotlyChart
          title="Trajectory: height against horizontal distance"
          data={path}
          layout={{
            xaxis: { title: { text: "x (m)" } },
            yaxis: { title: { text: "y (m)" }, rangemode: "tozero" },
          }}
          follow={followPath(series.t, series.x_numerical, series.y_numerical)}
        />
      </Graph>
      <Graph name="Height">
        <PlotlyChart
          title="Height against time"
          data={height}
          layout={{
            xaxis: { title: { text: "t (s)" } },
            yaxis: { title: { text: "y (m)" }, rangemode: "tozero" },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="Energy">
        <PlotlyChart
          title="Energy against time"
          data={energy}
          layout={{
            xaxis: { title: { text: "t (s)" } },
            yaxis: { title: { text: "Energy (J)" } },
          }}
          follow={followTime}
        />
        <p className="note">
          The dashed line should be flat: energy lost to drag is accounted for, so any drift is
          numerical error (integration error, plus interpolation between solver steps).
        </p>
      </Graph>
    </GraphTabs>
  );
}

/** Results: the exact flight quantities, and the launch-angle sweep built on them. */
export function ProjectileSummary({
  result,
  referenceRun,
}: Props & { referenceRun?: ReferenceRun }) {
  const { analytical, metadata } = result;
  return (
    <>
      <dl className="stats">
        {METRICS.map(({ key, label, unit }) => (
          <div key={key}>
            <dt>{label} (analytical)</dt>
            <dd>
              {formatSig(analytical[key], 8)} {unit}
            </dd>
          </div>
        ))}
      </dl>
      <p className="note">{analytical.method_note}</p>
      <CsvDownloads response={result} />
      {/* Keyed by run, so a new simulation clears any earlier sweep. */}
      <AngleSweepPanel
        key={metadata.run_id}
        parameters={result.parameters}
        referenceRun={referenceRun}
      />
    </>
  );
}

/** Validation: the numerical solution checked against the exact one, and the run record. */
export function ProjectileValidation({ result }: Props) {
  const { analytical, numerical, comparison, metadata } = result;
  return (
    <>
      <h3>Analytical vs numerical</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Quantity</th>
              <th scope="col">Analytical</th>
              <th scope="col">Numerical</th>
              <th scope="col">Abs. error</th>
              <th scope="col">Rel. error</th>
            </tr>
          </thead>
          <tbody>
            {METRICS.map(({ key, label, unit }) => (
              <tr key={key}>
                <th scope="row">
                  {label} <span className="unit">({unit})</span>
                </th>
                <td className="num">{formatSig(analytical[key], 8)}</td>
                <td className="num">{formatSig(numerical[key], 8)}</td>
                <td className="num">{formatExp(comparison[key].absolute)}</td>
                <td className="num">{relError(comparison[key])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="stats">
        <div>
          <dt>Max position error (at solver steps)</dt>
          <dd data-testid="max-position-error">{formatExp(comparison.max_position_error)} m</dd>
        </div>
        <div>
          <dt>Max energy-balance residual</dt>
          <dd>{formatExp(comparison.max_energy_balance_residual)} × E₀</dd>
        </div>
        <div>
          <dt>Solver work</dt>
          <dd>
            {numerical.n_steps} steps, {numerical.n_rhs_evaluations} evaluations
          </dd>
        </div>
      </dl>

      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={metadata} />
    </>
  );
}

/** Assumptions: what the model takes as given. */
export function ProjectileAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

/**
 * Memoised: the charts redraw only when the result changes, not on every keystroke in the
 * form (which re-renders the page but leaves the result object the same).
 */
export const ProjectileCharts = memo(ProjectileChartsView);
