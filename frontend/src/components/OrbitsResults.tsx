"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { TwoBodyResponse } from "@/lib/api/client";
import { INK } from "@/lib/charts/ink";
import { formatSig } from "@/lib/format";
import { withClosest } from "@/lib/orbits/closest";
import { orbitPath } from "@/lib/orbits/path";
import { followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";

type Props = { result: TwoBodyResponse };

const DAY = 86400; // s

const FORMULA = "formula (from the starting state, in floating point)";
const THIRD_LAW_LABEL = "exact by construction; the independent check is in the tests";

function apsides(result: TwoBodyResponse): Data[] {
  const { a, e, omega } = result.elements;
  if (!(e >= 1e-9)) return [];
  const f = result.m1 / (result.m1 + result.m2);
  const c = Math.cos(omega);
  const sn = Math.sin(omega);
  const peri = f * a * (1 - e);
  const apo = -f * a * (1 + e);
  return [
    {
      x: [peri * c, apo * c],
      y: [peri * sn, apo * sn],
      text: ["Closest", "Farthest"],
      name: "Body 2, closest and farthest",
      mode: "markers+text",
      textposition: "top center",
      marker: { symbol: "circle-open", size: 9 },
    } as Data,
  ];
}

/** Visualisation: the paths about the barycentre (equal aspect), r(t), the energies, dA/dt. */
function OrbitsChartsView({ result }: Props) {
  const { samples: s } = result;
  const drawn = useMemo(() => orbitPath(result), [result]);
  const near = useMemo(() => withClosest(result), [result]);
  const paths = useMemo<Data[]>(
    () => [
      { x: drawn.x1, y: drawn.y1, name: "Body 1", mode: "lines", line: { width: 2 } } as Data,
      { x: drawn.x2, y: drawn.y2, name: "Body 2", mode: "lines", line: { width: 2 } } as Data,
      {
        x: [0],
        y: [0],
        name: "Centre of mass",
        mode: "markers",
        marker: { symbol: "x", size: 10, color: INK },
      } as Data,
      // Body 2 at periapsis and apoapsis: r = a(1 ∓ e) along the eccentricity vector, scaled by
      // m₁/M about the barycentre. A circular orbit has no periapsis (e is rounding noise).
      ...apsides(result),
    ],
    [drawn, result],
  );
  const radius = useMemo<Data[]>(
    () => [{ x: near.t, y: near.r, name: "Distance apart", mode: "lines" }],
    [near],
  );
  const energies = useMemo<Data[]>(
    () => [
      { x: near.t, y: near.kinetic, name: "Kinetic", mode: "lines" },
      { x: near.t, y: near.potential, name: "Potential", mode: "lines" },
      { x: s.t, y: s.total, name: "Total", mode: "lines" },
    ],
    [s, near],
  );
  const areal = useMemo<Data[]>(
    () => [{ x: s.t, y: s.areal_velocity, name: "Area swept each second", mode: "lines" }],
    [s],
  );
  return (
    <GraphTabs>
      <Graph name="Distance apart">
        <PlotlyChart
          title="Separation r against time (samples of the exact solution)"
          data={radius}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Distance apart (m)" }, rangemode: "tozero" },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="Energy">
        <PlotlyChart
          title="Kinetic, potential and total energy (total is constant)"
          data={energies}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Energy (J)" } },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="Area swept">
        <PlotlyChart
          title="Areal velocity against time (flat: Kepler's second law)"
          data={areal}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Area swept each second (m²/s)" }, rangemode: "tozero" },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="Paths">
        <PlotlyChart
          title="Paths of both bodies about the barycentre (samples of the exact solution, to scale)"
          data={paths}
          layout={{
            xaxis: { title: { text: "Position x (m)" } },
            yaxis: { title: { text: "Position y (m)" }, scaleanchor: "x", scaleratio: 1 },
          }}
        />
      </Graph>
    </GraphTabs>
  );
}

/** Results: the elements, each labelled by how it was obtained, then the notes and the CSV. */
export function OrbitsSummary({ result: r }: Props) {
  const el = r.elements;
  const speedText = el.speed0 < el.escape_speed0 ? "below the escape speed: bound" : "not bound";
  const rows: [string, string, string][] = [
    ["Semi-major axis a", `${formatSig(el.a, 8)} m`, FORMULA],
    ["Eccentricity e", formatSig(el.e, 8), FORMULA],
    [
      "Period T",
      `${formatSig(el.period, 8)} s = ${formatSig(el.period / DAY, 8)} days`,
      "formula (Kepler's third law)",
    ],
    ["Periapsis a(1 − e)", `${formatSig(el.periapsis, 8)} m`, FORMULA],
    ["Apoapsis a(1 + e)", `${formatSig(el.apoapsis, 8)} m`, FORMULA],
    [
      "Escape speed at the start vs speed",
      `${formatSig(el.escape_speed0, 8)} m/s vs ${formatSig(el.speed0, 8)} m/s (${speedText})`,
      FORMULA,
    ],
    [
      "Kepler's third law: T and 2π√(a³/μ)",
      `${formatSig(el.period, 10)} s and ${formatSig(r.third_law_period, 10)} s`,
      THIRD_LAW_LABEL,
    ],
    ["Specific energy ε", `${formatSig(el.energy, 8)} J/kg`, FORMULA],
    ["Specific angular momentum h", `${formatSig(el.h, 8)} m²/s`, FORMULA],
    ["Periods in the run", formatSig(r.periods_in_run, 6), FORMULA],
    [
      "Periapsis and apoapsis passages",
      `${r.periapsis_passages} and ${r.apoapsis_passages}`,
      "formula (counted from the mean anomaly)",
    ],
    [
      "Kepler iterations (most at one sample)",
      String(r.kepler_max_iterations),
      "numerical (Newton's method on Kepler's equation)",
    ],
  ];
  return (
    <>
      <div className="table-scroll">
        <table aria-label="Orbit elements">
          <thead>
            <tr>
              <th>Quantity</th>
              <th>Value</th>
              <th>How it was obtained</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value, how]) => (
              <tr key={label}>
                <th scope="row">
                  <Maths text={label} />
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
        The orbit is the exact solution of the two-body problem; the samples are Kepler&apos;s
        equation solved at each time, to rounding, so there is no step size and no drift to tune.
        The conservation lines in Validation measure rounding, not a solver error.
      </p>
      {/* The table's third-law row says what the backend's third-law note says. */}
      {r.notes
        .filter((n) => !n.startsWith("Kepler's third law"))
        .map((n) => (
          <p key={n} className="note" data-testid="run-note">
            <Maths text={n} />
          </p>
        ))}
      <CsvDownloads response={r} />
    </>
  );
}

/** Validation: the per-run conservation checks and the record. */
export function OrbitsValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function OrbitsAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export const OrbitsCharts = memo(OrbitsChartsView);
