"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { GasResponse } from "@/lib/api/client";
import { INK } from "@/lib/charts/ink";
import { formatSig } from "@/lib/format";
import { followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";
import { SPECIES_COLOURS } from "./animation/GasScene";

type Props = { result: GasResponse };

const U = 1.6605390666e-27; // kg, atomic mass constant (CODATA 2018), for the species names

/** "Species 1 (40 discs, 39.9 u)": the mass in atomic mass units reads better than 6.6e-26 kg. */
export function speciesName(r: GasResponse, k: number): string {
  const sp = r.species_results[k];
  if (!sp) return `Species ${k + 1}`;
  return `Species ${k + 1} (${sp.count} discs, ${formatSig(sp.mass / U, 4)} u)`;
}

/** The labels that say how each statistical result was obtained (plan, slice 4 item 2). */
export const LABELS = {
  timeAverage:
    "observed: a time average over the run after equilibration, ± one standard error from 20 " +
    "time blocks",
  virial: "approximate reference: the virial series to the third coefficient (cited)",
  henderson: "approximate reference: Henderson's equation of state for hard discs (cited)",
  ks: "statistical test: Kolmogorov-Smirnov against the exact finite-N law",
  exact: "exact from the inputs (in floating point)",
} as const;

/** Visualisation: each species' speed histogram with both laws, Z and T per time block. */
function GasChartsView({ result: r }: Props) {
  const histograms = useMemo<Data[][]>(
    () =>
      r.histograms.map((h) => {
        const centres = h.edges.slice(0, -1).map((e, i) => (e + (h.edges[i + 1] ?? e)) / 2);
        const width = (h.edges[1] ?? 0) - (h.edges[0] ?? 0);
        return [
          {
            x: centres,
            y: h.counts,
            width: centres.map(() => width),
            type: "bar",
            name: "Measured speeds",
            marker: { color: "#9ca3af" },
          } as Data,
          {
            x: centres,
            y: h.finite_n,
            name: "Exact law for this many discs",
            mode: "lines",
            line: { width: 2, color: INK },
          } as Data,
          {
            x: centres,
            y: h.maxwell_boltzmann,
            name: "Maxwell-Boltzmann law",
            mode: "lines",
            line: { width: 2, dash: "dash", color: "#dc2626" },
          } as Data,
        ];
      }),
    [r],
  );
  const b = r.blocks;
  const mid = useMemo(() => b.t_start.map((t0, i) => (t0 + (b.t_end[i] ?? t0)) / 2), [b]);
  const zData = useMemo<Data[]>(() => {
    const span = [b.t_start[0] ?? 0, b.t_end[b.t_end.length - 1] ?? 0];
    return [
      {
        x: mid,
        y: b.z,
        name: "Measured Z, one point per time slot",
        mode: "lines+markers",
      } as Data,
      {
        x: span,
        y: [r.z_virial, r.z_virial],
        name: "Virial series, a formula (approximate)",
        mode: "lines",
        line: { dash: "dot" },
      } as Data,
      {
        x: span,
        y: [r.z_henderson, r.z_henderson],
        name: "Henderson's formula (approximate)",
        mode: "lines",
        line: { dash: "dash" },
      } as Data,
      {
        x: span,
        y: [1, 1],
        name: "Ideal gas (Z = 1)",
        mode: "lines",
        line: { color: "#9ca3af", width: 1 },
      } as Data,
    ];
  }, [b, mid, r.z_virial, r.z_henderson]);
  const tData = useMemo<Data[]>(
    () =>
      b.temperature.map(
        (ts, k) =>
          ({
            x: mid,
            y: ts,
            name: speciesName(r, k),
            mode: "lines+markers",
            line: { color: SPECIES_COLOURS[k % SPECIES_COLOURS.length] },
          }) as Data,
      ),
    [b, mid, r],
  );

  if (!r.equilibrated) {
    return (
      <p className="api-error" data-testid="not-equilibrated">
        Not equilibrated: some disc had fewer than 10 collisions with other discs, so no statistics
        were taken (no histogram, no pressure, no temperature). Run more events or make the gas
        denser.
      </p>
    );
  }
  return (
    <GraphTabs>
      {histograms.map((data, k) => (
        <Graph key={k} name={histograms.length > 1 ? `Speeds, species ${k + 1}` : "Speeds"}>
          <PlotlyChart
            title={`Speeds of ${speciesName(r, k)}: measured against both laws`}
            data={data}
            layout={{
              xaxis: { title: { text: "Speed (m/s)" } },
              yaxis: { title: { text: "Number of speeds measured" } },
              bargap: 0,
            }}
          />
        </Graph>
      ))}
      {b.z.length > 0 && (
        <Graph name="Pressure (Z)">
          <PlotlyChart
            title="Compressibility factor Z = P A′/(N k_B T) per time block"
            data={zData}
            layout={{
              xaxis: { title: { text: "Time (s)" } },
              yaxis: { title: { text: "Pressure ÷ ideal gas pressure (Z)" } },
            }}
            follow={followTime}
          />
        </Graph>
      )}
      {b.z.length > 0 && (
        <Graph name="Temperature">
          <PlotlyChart
            title="Temperature of each species per time block"
            data={tData}
            layout={{
              xaxis: { title: { text: "Time (s)" } },
              yaxis: { title: { text: "Temperature (K)" } },
            }}
            follow={followTime}
          />
        </Graph>
      )}
    </GraphTabs>
  );
}

const orDash = (v: number | null | undefined, f: (x: number) => string) =>
  v === null || v === undefined ? "—" : f(v);

/** Results: the gas, the headline values each with its label, and the notes. */
export function GasSummary({ result: r }: Props) {
  const rows: [string, string, string][] = [
    ["Discs N", String(r.n), LABELS.exact],
    ["Packing fraction η′ = N π R²/A′", formatSig(r.eta, 4), LABELS.exact],
    [
      "Events (collisions with discs and walls)",
      `${r.events} (${r.pair_events} between discs)`,
      "counted",
    ],
    ["Collisions between discs per disc", formatSig(r.pair_collisions_per_disc, 4), "counted"],
    [
      "Equilibrated",
      r.equilibrated
        ? `yes, at t = ${orDash(r.t_equilibrated, (t) => formatSig(t, 4))} s`
        : "no (not equilibrated)",
      "every disc had at least 10 collisions with other discs",
    ],
    ["End time", `${formatSig(r.t_end, 6)} s`, "exact event times (in floating point)"],
    [
      "Temperature T = KE/(N k_B)",
      `${formatSig(r.temperature_measured, 6)} K`,
      "from the kinetic energy, constant up to rounding (elastic collisions)",
    ],
    [
      "Kinetic energy KE₀ → KE_end",
      `${formatSig(r.ke0, 8)} → ${formatSig(r.ke_end, 8)} J`,
      "conserved up to rounding (check G1)",
    ],
    [
      "Compressibility factor Z",
      orDash(r.z, (z) => `${formatSig(z, 5)} ± ${orDash(r.z_se, (s) => formatSig(s, 2))}`),
      LABELS.timeAverage,
    ],
    ["Z, virial series", formatSig(r.z_virial, 5), LABELS.virial],
    ["Z, Henderson", formatSig(r.z_henderson, 5), LABELS.henderson],
  ];
  r.species_results.forEach((sp, k) => {
    rows.push(
      [
        `Temperature, ${speciesName(r, k)}`,
        orDash(sp.temperature, (t) => `${formatSig(t, 5)} K`),
        "observed: time average of KE_s/(n_s k_B) after equilibration",
      ],
      [
        `Speed test, ${speciesName(r, k)}`,
        sp.ks_pvalue === null || sp.ks_pvalue === undefined
          ? r.equilibrated
            ? `no test: not enough samples (${sp.speed_samples} spaced samples, at least 200 needed)`
            : "no test: not equilibrated"
          : `D = ${orDash(sp.ks_statistic, (d) => formatSig(d, 3))}, p = ${formatSig(sp.ks_pvalue, 3)} (${sp.speed_samples} samples)`,
        `${LABELS.ks}, α = ${r.species_results.length === 2 ? "0.0005 per species" : "0.001"}`,
      ],
    );
  });
  return (
    <>
      {!r.equilibrated && (
        <p className="api-error" data-testid="not-equilibrated-summary">
          Not equilibrated: the statistics are left out, which is neither a pass nor a fail.
        </p>
      )}
      <div className="table-scroll">
        <table aria-label="Gas results">
          <thead>
            <tr>
              <th scope="col">Quantity</th>
              <th scope="col">Value</th>
              <th scope="col">How it was obtained</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, v, how]) => (
              <tr key={label}>
                <th scope="row">
                  <Maths text={label} />
                </th>
                <td>{v}</td>
                <td className="note">
                  <Maths text={how} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        A statistical test can only fail to find a difference: a pass means the speeds are
        consistent with the law at this sample size, not that they are proved to follow it. With α =
        0.001 a correct law still fails about once in a thousand runs.
      </p>
      {r.notes.map((n) => (
        <p key={n} className="note" data-testid="run-note">
          <Maths text={n} />
        </p>
      ))}
      <CsvDownloads response={r} />
    </>
  );
}

/** Validation: the per-run checks (G1-G6) and the record. */
export function GasValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function GasAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export const GasCharts = memo(GasChartsView);
