"use client";

import type { Data } from "plotly.js";
import { useMemo } from "react";

import type {
  OrbitIntegratorMethod,
  OrbitIntegratorResponse,
  OrbitIntegratorRun,
} from "@/lib/api/client";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";

type Props = { result: OrbitIntegratorResponse };

export const METHOD_LABELS: Record<OrbitIntegratorMethod, string> = {
  euler: "Euler (order 1)",
  rk4: "RK4 (order 4)",
  symplectic_euler: "Symplectic Euler (order 1)",
  velocity_verlet: "Velocity Verlet (order 2)",
};
const COLORS: Record<OrbitIntegratorMethod, string> = {
  euler: "#d55e00",
  rk4: "#0072b2",
  symplectic_euler: "#cc79a7",
  velocity_verlet: "#009e73",
};
const DASHES = ["solid", "dash", "dot", "dashdot"] as const;
const AU = 1.495978707e11; // m, only to scale the path chart's axes
const QUANTITIES = [
  ["position", "Position"],
  ["energy", "Energy"],
  ["angular_momentum", "Angular momentum"],
  ["lrl", "Eccentricity vector"],
] as const;

const runName = (r: OrbitIntegratorRun) => `${r.method}, ${r.steps_per_orbit} steps/orbit`;

/** One trace per run: the error at the orbit ends k >= 1 (k = 0 is exactly zero). */
function errorTraces(
  result: OrbitIntegratorResponse,
  pick: (r: OrbitIntegratorRun) => number[],
  absolute: boolean,
): Data[] {
  return result.runs.flatMap((r) => {
    const orbit = r.orbit_ends.orbit.slice(1);
    const y = pick(r)
      .slice(1)
      .map((v) => (absolute ? Math.abs(v) : v));
    if (orbit.length === 0) return [];
    return [
      {
        x: orbit,
        y,
        name: runName(r),
        mode: "lines+markers",
        line: {
          color: COLORS[r.method],
          width: 1.5,
          dash: DASHES[result.steps_per_orbit.indexOf(r.steps_per_orbit) % 4],
        },
        marker: { color: COLORS[r.method], size: 4 },
      } as Data,
    ];
  });
}

export function IntegratorOrbitsCharts({ result }: Props) {
  const energy = useMemo(
    () => errorTraces(result, (r) => r.orbit_ends.energy_error, true),
    [result],
  );
  const lmom = useMemo(
    () => errorTraces(result, (r) => r.orbit_ends.angular_momentum_error, false),
    [result],
  );
  const phase = useMemo(
    () => errorTraces(result, (r) => r.orbit_ends.phase_error, false),
    [result],
  );
  const paths = useMemo<Data[]>(
    () => [
      {
        x: result.exact_path.x.map((v) => v / AU),
        y: result.exact_path.y.map((v) => v / AU),
        name: "exact ellipse",
        mode: "lines",
        line: { color: "#000000", width: 2 },
      },
      ...result.runs
        .filter((r) => r.last_orbit_path.x.length > 0)
        .map(
          (r) =>
            ({
              x: r.last_orbit_path.x.map((v) => v / AU),
              y: r.last_orbit_path.y.map((v) => v / AU),
              name: runName(r),
              mode: "lines",
              line: {
                color: COLORS[r.method],
                width: 1,
                dash: DASHES[result.steps_per_orbit.indexOf(r.steps_per_orbit) % 4],
              },
            }) as Data,
        ),
    ],
    [result],
  );
  const xaxis = { title: { text: "Orbit number" } };
  return (
    <>
      <PlotlyChart
        title="Energy error against orbit"
        data={energy}
        layout={{ xaxis, yaxis: { title: { text: "|E − E₀| / |E₀|" }, type: "log" } }}
      />
      <PlotlyChart
        title="Angular-momentum error against orbit"
        data={lmom}
        layout={{ xaxis, yaxis: { title: { text: "(L − L₀) / |L₀|" } } }}
      />
      <PlotlyChart
        title="Phase error against orbit"
        data={phase}
        layout={{ xaxis, yaxis: { title: { text: "Phase error (rad)" } } }}
      />
      <PlotlyChart
        title="Last orbit against the exact ellipse"
        data={paths}
        layout={{
          xaxis: { title: { text: "x (au)" } },
          yaxis: { title: { text: "y (au)" }, scaleanchor: "x" },
        }}
      />
    </>
  );
}

export function IntegratorOrbitsSummary({ result }: Props) {
  const stopped = result.runs.filter((r) => r.stop_reason !== null);
  return (
    <>
      <p className="note">
        Orbit: e = {result.orbit.e.toFixed(4)}, period {result.orbit.period.toExponential(4)} s
        (exact, from the starting state). Errors are measured against the exact Kepler orbit.
      </p>
      <h3>Fitted growth of the error with orbit number</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Method, steps per orbit</th>
              {QUANTITIES.map(([, label]) => (
                <th key={label} scope="col">
                  {label}: slope s in t^s
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.runs.map((r) => (
              <tr
                key={`${r.method}-${r.steps_per_orbit}`}
                data-testid={`growth-${r.method}-${r.steps_per_orbit}`}
              >
                <th scope="row">
                  {METHOD_LABELS[r.method]}, {r.steps_per_orbit}
                </th>
                {QUANTITIES.map(([q]) => {
                  const fit = r.growth.find((g) => g.quantity === q);
                  return (
                    <td key={q} className="num">
                      {fit && fit.slope !== null ? `${fit.slope.toFixed(2)} ${fit.label}` : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Slopes are least-squares fits to what these runs did; they are observations, not theorems. A
        dash means too few orbit ends to fit.
      </p>
      {stopped.length > 0 && (
        <>
          <h3>Runs that stopped early</h3>
          <ul>
            {stopped.map((r) => (
              <li key={`${r.method}-${r.steps_per_orbit}`}>
                {METHOD_LABELS[r.method]}, {r.steps_per_orbit} steps/orbit:{" "}
                <span data-testid={`stop-${r.method}-${r.steps_per_orbit}`}>
                  stopped: {(r.stop_reason ?? "").replaceAll("_", " ")} after orbit{" "}
                  {r.orbits_completed}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <CsvDownloads response={result} />
    </>
  );
}

export function IntegratorOrbitsAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export function IntegratorOrbitsValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}
