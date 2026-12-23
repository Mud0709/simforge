"use client";

import type { Data } from "plotly.js";
import { useMemo } from "react";

import type {
  OrbitIntegratorMethod,
  OrbitIntegratorResponse,
  OrbitIntegratorRun,
} from "@/lib/api/client";
import { INK } from "@/lib/charts/ink";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { OrbitScene } from "./animation/OrbitScene";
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

const runName = (r: OrbitIntegratorRun) =>
  `${METHOD_LABELS[r.method].replace(/ \(.*/, "")}, ${r.steps_per_orbit} steps/orbit`;

/** One trace per run: the error at the orbit ends k >= 1 (k = 0 is exactly zero). */
function errorTraces(
  result: OrbitIntegratorResponse,
  pick: (r: OrbitIntegratorRun) => number[],
): Data[] {
  return result.runs.flatMap((r) => {
    const orbit = r.orbit_ends.orbit.slice(1);
    const y = pick(r).slice(1);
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

/** One trace per run: the largest |energy error| in each envelope bin, at the bin's end in
 * orbits. A symplectic method's error swings within every orbit and can be near its smallest
 * at the orbit end, so orbit-end values alone would hide its band. Zeros are left out (log axis). */
function energyTraces(result: OrbitIntegratorResponse): Data[] {
  const period = result.orbit.period;
  return result.runs.flatMap((r) => {
    const env = r.energy_envelope;
    const points = env.t_end
      .map((t, i) => ({ x: t / period, y: Math.max(Math.abs(env.lo[i]!), Math.abs(env.hi[i]!)) }))
      .filter((p) => p.x > 0 && p.y > 0);
    if (points.length === 0) return [];
    return [
      {
        x: points.map((p) => p.x),
        y: points.map((p) => p.y),
        name: runName(r),
        mode: "lines",
        line: {
          color: COLORS[r.method],
          width: 1.5,
          dash: DASHES[result.steps_per_orbit.indexOf(r.steps_per_orbit) % 4],
        },
      } as Data,
    ];
  });
}

/** The exact Kepler orbit over one period, about the barycentre (plan D11); the methods are not
 * animated. exact_path is the separation r = r2 − r1 at equal times over one period, so
 * r1 = −m2 r/M and r2 = m1 r/M. */
export function exactOrbitScene(result: Props["result"]) {
  const { x, y } = result.exact_path;
  const total = result.m1 + result.m2;
  const [f1, f2] = [-result.m2 / total, result.m1 / total];
  return (
    <>
      <OrbitScene
        key={result.metadata.run_id}
        t={x.map((_, i) => (result.orbit.period * i) / (x.length - 1))}
        x1={x.map((v) => f1 * v)}
        y1={y.map((v) => f1 * v)}
        x2={x.map((v) => f2 * v)}
        y2={y.map((v) => f2 * v)}
        fewSamples={false}
      />
      <p className="note">
        The exact orbit, for reference. The methods are compared in the graphs.
      </p>
    </>
  );
}

export function IntegratorOrbitsCharts({ result }: Props) {
  const energy = useMemo(() => energyTraces(result), [result]);
  const lmom = useMemo(
    () => errorTraces(result, (r) => r.orbit_ends.angular_momentum_error),
    [result],
  );
  const phase = useMemo(() => errorTraces(result, (r) => r.orbit_ends.phase_error), [result]);
  const paths = useMemo<Data[]>(
    () => [
      {
        x: result.exact_path.x.map((v) => v / AU),
        y: result.exact_path.y.map((v) => v / AU),
        name: "True orbit (exact)",
        mode: "lines",
        line: { color: INK, width: 2 },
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
    <GraphTabs>
      <Graph name="Energy error">
        <PlotlyChart
          title="Largest energy error against orbit"
          data={energy}
          height={400}
          layout={{
            xaxis,
            yaxis: { title: { text: "Largest energy error (share of start)" }, type: "log" },
          }}
        />
        <p className="note">
          Each point is the largest energy error over a stretch of steps (at most 200 stretches per
          run), so the swing inside every orbit is kept: the symplectic methods&apos; errors rise
          and fall within each orbit and are often near their smallest at the orbit end.
        </p>
      </Graph>
      <Graph name="Angular momentum error">
        <PlotlyChart
          title="Angular-momentum error against orbit"
          data={lmom}
          height={400}
          layout={{ xaxis, yaxis: { title: { text: "Angular momentum error (share of start)" } } }}
        />
      </Graph>
      <Graph name="Phase error">
        <PlotlyChart
          title="Phase error against orbit"
          data={phase}
          height={400}
          layout={{ xaxis, yaxis: { title: { text: "Angle ahead or behind (rad)" } } }}
        />
      </Graph>
      <Graph name="Last orbit">
        <PlotlyChart
          title="Last orbit against the exact ellipse"
          data={paths}
          layout={{
            xaxis: { title: { text: "Position x (au)" } },
            yaxis: { title: { text: "Position y (au)" }, scaleanchor: "x" },
          }}
        />
      </Graph>
    </GraphTabs>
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
