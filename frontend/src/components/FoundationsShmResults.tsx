"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { FoundationsShmResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";
import { OscillatorScene } from "./animation/OscillatorScene";
import { PendulumScene } from "./animation/PendulumScene";

type Props = { result: FoundationsShmResponse };

const SL = "IB C.1 (SL and HL)";
const HL = "IB C.1 (HL)";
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
  const c = r.curves;
  const charts = useMemo(() => {
    const line = (y: readonly number[], name: string, yaxis = "y"): Data =>
      ({ x: c.t, y, name, mode: "lines", yaxis }) as Data;
    return {
      motion: [line(c.x, "x (m)"), line(c.v, "v (m/s)", "y2"), line(c.a, "a (m/s²)", "y3")],
      ax: [{ x: c.x, y: c.a, name: "a against x", mode: "lines" } as Data],
      vx: [{ x: c.x, y: c.v, name: "v against x", mode: "lines" } as Data],
      energy: [
        line(c.ek, "Kinetic energy"),
        line(c.ep, "Potential energy"),
        line(
          c.t.map(() => r.shm.total_energy),
          "Total energy",
        ),
      ],
    };
  }, [c, r.shm.total_energy]);
  return (
    <GraphTabs>
      <Graph name="Motion graphs">
        <PlotlyChart
          title="Displacement, velocity and acceleration against time"
          data={charts.motion}
          height={460}
          layout={{
            grid: { rows: 3, columns: 1, pattern: "coupled" },
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Displacement x (m)" } },
            yaxis2: { title: { text: "Velocity v (m/s)" } },
            yaxis3: { title: { text: "Acceleration a (m/s²)" } },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="a against x">
        <PlotlyChart
          title="Acceleration against displacement: a = −ω²x, a straight line through the origin"
          data={charts.ax}
          layout={{
            xaxis: { title: { text: "Displacement x (m)" } },
            yaxis: { title: { text: "Acceleration a (m/s²)" } },
          }}
        />
      </Graph>
      <Graph name="v against x">
        <PlotlyChart
          title="Velocity against displacement (HL): v = ±ω√(x₀² − x²)"
          data={charts.vx}
          layout={{
            xaxis: { title: { text: "Displacement x (m)" } },
            yaxis: { title: { text: "Velocity v (m/s)" } },
          }}
        />
      </Graph>
      <Graph name="Energy">
        <PlotlyChart
          title="Energy against time (HL)"
          data={charts.energy}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Energy (J)" } },
          }}
          follow={followTime}
        />
      </Graph>
    </GraphTabs>
  );
}

/** Two periods of the motion, of a mass on a spring or of a pendulum. */
export function shmScene(r: FoundationsShmResponse) {
  const c = r.curves;
  if (r.setup.kind === "pendulum") {
    // x is the distance along the arc, so the angle is x ÷ l.
    const { length } = r.setup;
    return (
      <PendulumScene
        key={r.metadata.run_id}
        t={c.t}
        theta={c.x.map((x) => (x / length!) * (180 / Math.PI))}
        speed={c.v}
        caption="Drawn from the small-angle formula. The arrow is the bob's velocity."
      />
    );
  }
  return (
    <OscillatorScene
      key={r.metadata.run_id}
      t={c.t}
      x={c.x_engine}
      xExact={c.x}
      cycles={2}
      reference="the exact solution"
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

export function FoundationsShmSummary({ result: r }: Props) {
  const f = (x: number, unit: string) => `${formatSig(x, 6)} ${unit}`;
  const s = r.shm;
  const pendulum = r.setup.kind === "pendulum";
  const rows: Row[] = [
    [
      pendulum ? "Angular frequency ω = √(g/l)" : "Angular frequency ω = √(k/m)",
      f(s.omega, "rad/s"),
      FORMULA,
      SL,
    ],
    [
      pendulum ? "Period T = 2π√(l/g)" : "Period T = 2π√(m/k)",
      f(s.period, "s"),
      pendulum ? "formula (small-angle approximation)" : FORMULA,
      SL,
    ],
    ["Frequency f = 1/T", f(s.frequency, "Hz"), FORMULA, SL],
    [
      pendulum ? "Amplitude x₀ = lθ₀ (along the arc)" : "Amplitude x₀",
      f(s.amplitude, "m"),
      pendulum ? FORMULA : "input",
      SL,
    ],
    ["Largest acceleration ω²x₀", f(s.max_acceleration, "m/s²"), FORMULA, SL],
    ["Largest speed ωx₀", f(s.max_speed, "m/s"), FORMULA, HL],
    ["Total energy ½mω²x₀²", f(s.total_energy, "J"), FORMULA, HL],
    ["Start: x₀ sin φ and ωx₀ cos φ", `${f(s.x_start, "m")}, ${f(s.v_start, "m/s")}`, FORMULA, HL],
  ];
  if (s.period_exact != null && s.period_error != null) {
    rows.push(
      [
        "Exact period, released from rest at θ₀",
        f(s.period_exact, "s"),
        "formula (elliptic integral by the arithmetic-geometric mean), checked by integration",
        BEYOND,
      ],
      ["SHM period too short by", `${formatSig(s.period_error * 100, 3)} %`, FORMULA, BEYOND],
    );
  }
  if (s.energy_exact != null) {
    rows.push(["Exact energy mgl(1 − cos θ₀)", f(s.energy_exact, "J"), FORMULA, BEYOND]);
  }
  return (
    <>
      <Table rows={rows} label="SHM results" />
      {r.notes.map((n) => (
        <p key={n} className="note" data-testid="run-note">
          <Maths text={n} />
        </p>
      ))}
      <CsvDownloads response={r} />
    </>
  );
}

export function FoundationsShmValidation({ result }: Props) {
  return (
    <>
      <p className="note">
        <Badge text="Model identity, not a claim about real springs" /> These checks test the
        arithmetic and agreement with the main lab&apos;s oscillator engine; the formulas are tested
        against 50-digit arithmetic and hand-worked values in the test suite.
      </p>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function FoundationsShmAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export const FoundationsShmCharts = memo(ChartsView);
