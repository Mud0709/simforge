"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { FoundationsGravityResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";
import { OneBodyFieldMap, TwoBodyFieldScene } from "./foundations/FieldScene";
import { OrbitScene } from "./animation/OrbitScene";

type Props = { result: FoundationsGravityResponse };

const SL = "IB D.1 (SL and HL)";
const HL = "IB D.1 (HL)";
const BEYOND = "Beyond IB";
const FORMULA = "formula";

function Badge({ text }: { text: string }) {
  return (
    <span className="badge" data-testid="ib-badge">
      {text}
    </span>
  );
}

function ChartsView({ result: r }: Props) {
  const orbit = useMemo<{ g: Data[]; v: Data[]; kepler: Data[] } | null>(() => {
    const c = r.orbit_curves;
    const o = r.orbit;
    if (!c || !o || r.setup.kind !== "circular_orbit") return null;
    const rr = r.setup.r;
    if (rr === undefined) return null;
    const mark = (y: number, name: string): Data =>
      ({ x: [rr], y: [y], name, mode: "markers", marker: { size: 10 } }) as Data;
    return {
      g: [
        { x: c.r, y: c.g, name: "g = GM/r²", mode: "lines" } as Data,
        mark(o.g_orbit, "This orbit"),
      ],
      v: [
        { x: c.r, y: c.potential, name: "V = −GM/r", mode: "lines" } as Data,
        mark(o.potential, "This orbit"),
      ],
      kepler: [
        {
          x: c.r.map((x) => x ** 3),
          y: c.period.map((t) => t ** 2),
          name: "T² against r³",
          mode: "lines",
        } as Data,
        { x: [rr ** 3], y: [o.period ** 2], name: "This orbit", mode: "markers" } as Data,
      ],
    };
  }, [r]);
  const line = useMemo<{ g: Data[]; v: Data[] } | null>(() => {
    const l = r.line_curves;
    const o = r.line;
    if (!l || !o) return null;
    const nul: Data = {
      x: [o.null_point],
      y: [0],
      name: "Where the pulls cancel (null point)",
      mode: "markers",
      marker: { symbol: "x", size: 12 },
    } as Data;
    return {
      g: [{ x: l.x, y: l.g, name: "Combined field g", mode: "lines" } as Data, nul],
      v: [{ x: l.x, y: l.potential, name: "Potential V", mode: "lines" } as Data],
    };
  }, [r]);

  if (orbit && r.samples) {
    return (
      <GraphTabs>
        <Graph name="Field strength">
          <PlotlyChart
            title="Field strength against distance from the centre (inverse square)"
            data={orbit.g}
            layout={{
              xaxis: { title: { text: "Distance from the centre r (m)" }, type: "log" },
              yaxis: { title: { text: "Field strength g (N/kg)" }, type: "log" },
            }}
          />
        </Graph>
        <Graph name="Field lines">
          <OneBodyFieldMap run={r} />
        </Graph>
        <Graph name="Kepler's third law">
          <PlotlyChart
            title="Kepler's third law: T² against r³ is a straight line through the origin"
            data={orbit.kepler}
            layout={{
              xaxis: { title: { text: "Orbit radius cubed r³ (m³)" } },
              yaxis: { title: { text: "Period squared T² (s²)" } },
            }}
          />
        </Graph>
        <Graph name="Potential">
          <PlotlyChart
            title="Gravitational potential against distance (HL; zero at infinity)"
            data={orbit.v}
            layout={{
              xaxis: { title: { text: "Distance from the centre r (m)" } },
              yaxis: { title: { text: "Potential V (J/kg)" } },
            }}
          />
        </Graph>
      </GraphTabs>
    );
  }
  if (line) {
    return (
      <GraphTabs>
        <Graph name="Field strength">
          <PlotlyChart
            title="Resultant field on the line between the surfaces (+ towards body 2)"
            data={line.g}
            layout={{
              xaxis: { title: { text: "Distance from body 1's centre (m)" } },
              yaxis: { title: { text: "Field strength g (N/kg)" } },
            }}
          />
        </Graph>
        <Graph name="Potential">
          <PlotlyChart
            title="Potential on the line (HL): the field is minus its gradient"
            data={line.v}
            layout={{
              xaxis: { title: { text: "Distance from body 1's centre (m)" } },
              yaxis: { title: { text: "Potential V (J/kg)" } },
            }}
          />
        </Graph>
      </GraphTabs>
    );
  }
  return null;
}

/** One period of the orbit, or a map of the field round two bodies, which does not move. */
export function gravityScene(r: FoundationsGravityResponse) {
  const s = r.samples;
  if (!s) return <TwoBodyFieldScene key={r.metadata.run_id} run={r} />;
  return (
    <OrbitScene
      key={r.metadata.run_id}
      t={s.t}
      x1={s.x1}
      y1={s.y1}
      x2={s.x2}
      y2={s.y2}
      fewSamples={false}
    />
  );
}

type Row = [string, string, string, string];

function Table({ rows, label }: { rows: Row[]; label: string }) {
  return (
    <div className="table-scroll">
      <table aria-label={label}>
        <thead>
          <tr>
            <th>Quantity</th>
            <th>Value</th>
            <th>How it was obtained</th>
            <th>Scope</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([q, v, how, badge]) => (
            <tr key={q}>
              <th scope="row">
                <Maths text={q} />
              </th>
              <td>{v}</td>
              <td>
                <Maths text={how} />
              </td>
              <td>
                <Badge text={badge} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FoundationsGravitySummary({ result: r }: Props) {
  const f = (x: number, unit: string) => `${formatSig(x, 6)} ${unit}`;
  let rows: Row[] = [];
  if (r.orbit) {
    const o = r.orbit;
    rows = [
      ["Field strength at the surface, GM/R²", f(o.g_surface, "N/kg"), FORMULA, SL],
      ["Field strength at the orbit, GM/r²", f(o.g_orbit, "N/kg"), FORMULA, SL],
      ["Gravitational force, GMm/r²", f(o.force, "N"), FORMULA, SL],
      ["Orbital speed √(GM/r)", f(o.speed, "m/s"), FORMULA, HL],
      [
        "Period 2π√(r³/GM)",
        `${f(o.period, "s")} = ${formatSig(o.period / 3600, 6)} h`,
        FORMULA,
        SL,
      ],
      [
        "T²/r³ and 4π²/(GM)",
        `${formatSig(o.t2_over_r3, 8)} and ${formatSig(o.four_pi_sq_over_gm, 8)} s²/m³`,
        "formula (Kepler's third law: the same for every orbit here)",
        SL,
      ],
      ["Potential V = −GM/r", f(o.potential, "J/kg"), FORMULA, HL],
      ["Kinetic energy GMm/(2r)", f(o.kinetic, "J"), FORMULA, HL],
      ["Potential energy −GMm/r", f(o.potential_energy, "J"), FORMULA, HL],
      ["Total energy −GMm/(2r)", f(o.total_energy, "J"), FORMULA, HL],
      ["Escape speed from the orbit", f(o.escape_speed, "m/s"), FORMULA, HL],
      ["Escape speed from the surface", f(o.escape_speed_surface, "m/s"), FORMULA, HL],
      [
        "Energy to reach this orbit from rest on the surface",
        f(o.launch_energy, "J"),
        "formula: E(orbit) − Ep(surface), non-rotating body",
        HL,
      ],
      [
        "Energy to move to the second orbit",
        f(o.change_energy, "J"),
        "formula: (GMm/2)(1/r − 1/r_new)",
        HL,
      ],
      ["Orbital speed at the second orbit", f(o.speed_new, "m/s"), FORMULA, HL],
      [
        "Two-body period (both bodies move)",
        f(o.engine_period, "s"),
        "formula: 2π√(a³/G(M + m)), started at the IB speed",
        BEYOND,
      ],
      [
        "Two-body eccentricity, = m/(M + m)",
        `${formatSig(o.engine_e, 6)} (m/(M + m) = ${formatSig(o.mass_ratio, 6)})`,
        "formula: the shape of the orbit, from its start",
        BEYOND,
      ],
    ];
  } else if (r.line) {
    const l = r.line;
    rows = [
      [
        "Null point x₀ = d/(1 + √(M₂/M₁))",
        `${f(l.null_point, "m")} from body 1's centre${l.null_between_surfaces ? "" : " (inside a body)"}`,
        FORMULA,
        SL,
      ],
      ["Resultant g at body 1's surface", f(l.g_surface_1, "N/kg"), FORMULA, SL],
      ["Resultant g at body 2's surface", f(l.g_surface_2, "N/kg"), FORMULA, SL],
      ["Potential at the null point", f(l.potential_at_null, "J/kg"), FORMULA, HL],
    ];
  }
  return (
    <>
      <Table rows={rows} label="Gravity results" />
      {r.notes.map((n) => (
        <p key={n} className="note" data-testid="run-note">
          <Maths text={n} />
        </p>
      ))}
      <CsvDownloads response={r} />
    </>
  );
}

export function FoundationsGravityValidation({ result }: Props) {
  return (
    <>
      <p className="note">
        <Badge text="Model identity, not a claim about real orbits" /> These checks test the
        arithmetic; the formulas are tested against 50-digit arithmetic and hand-worked values in
        the test suite.
      </p>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function FoundationsGravityAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export const FoundationsGravityCharts = memo(ChartsView);
