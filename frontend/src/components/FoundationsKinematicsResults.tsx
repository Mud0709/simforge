"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { FoundationsKinematicsResponse } from "@/lib/api/client";
import { COLOURS } from "@/lib/foundations/kit/build";
import { formatSig } from "@/lib/format";
import { heightMarks, pathMarks } from "@/lib/workspace/flightMarks";
import { followPath, followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";
import { MotionLineScene } from "./foundations/MotionLineScene";
import { ProjectileScene } from "./animation/ProjectileScene";

type Props = { result: FoundationsKinematicsResponse };

const SL = "IB A.1 (SL and HL)";
const QUALITATIVE = "Beyond IB (IB: qualitative only)";
const FORMULA = "formula";

function Badge({ text }: { text: string }) {
  return (
    <span className="badge" data-testid="ib-badge">
      {text}
    </span>
  );
}

function ChartsView({ result: r }: Props) {
  const line = useMemo(() => {
    const c = r.line_curves;
    if (!c) return null;
    const tr = (y: readonly number[], name: string, yaxis: string, color: string): Data =>
      ({ x: c.t, y, name, mode: "lines", yaxis, line: { color } }) as Data;
    // The colours of the letters beside the settings and of the arrows in the picture.
    return [
      tr(c.s, "s (m)", "y", COLOURS.orange),
      tr(c.v, "v (m/s)", "y2", COLOURS.blue),
      tr(c.a, "a (m/s²)", "y3", COLOURS.green),
    ];
  }, [r.line_curves]);
  const path = useMemo(() => {
    const c = r.projectile_curves;
    if (!c) return null;
    const out: Data[] = [{ x: c.x, y: c.y, name: "With no air", mode: "lines" } as Data];
    if (c.drag_x && c.drag_y) {
      out.push({
        x: c.drag_x,
        y: c.drag_y,
        name: "With air resistance (beyond IB)",
        mode: "lines",
        line: { dash: "dash" },
      } as Data);
    }
    // The colours of the two velocity arrows in the picture.
    const vel: Data[] = [
      {
        x: c.t,
        y: c.vx,
        name: "Horizontal velocity",
        mode: "lines",
        line: { color: COLOURS.blue },
      } as Data,
      {
        x: c.t,
        y: c.vy,
        name: "Vertical velocity",
        mode: "lines",
        line: { color: COLOURS.green },
      } as Data,
    ];
    const p = r.projectile;
    if (!p) return null;
    const flight = { ...c, maxHeight: p.max_height, range: p.range, flightTime: p.time_of_flight };
    out.push(pathMarks(flight));
    const height = [{ x: c.t, y: c.y, name: "Height", mode: "lines" } as Data, heightMarks(flight)];
    return { out, vel, height };
  }, [r.projectile_curves, r.projectile]);

  if (line) {
    return (
      <GraphTabs>
        <Graph name="Motion graphs">
          <PlotlyChart
            title="Displacement, velocity and acceleration against time"
            data={line}
            height={480}
            layout={{
              grid: { rows: 3, columns: 1, pattern: "coupled" },
              xaxis: { title: { text: "Time (s)" } },
              yaxis: { title: { text: "Displacement s (m)" } },
              yaxis2: { title: { text: "Velocity v (m/s)" } },
              yaxis3: { title: { text: "Acceleration a (m/s²)" } },
            }}
            follow={followTime}
          />
          <p className="note">
            The gradient of each graph gives the graph below it. The area under each graph gives the
            change in the graph above it.
          </p>
        </Graph>
      </GraphTabs>
    );
  }
  if (path && r.projectile_curves) {
    const c = r.projectile_curves;
    return (
      <GraphTabs>
        <Graph name="Path">
          <PlotlyChart
            title="Path of the projectile"
            data={path.out}
            layout={{
              xaxis: { title: { text: "Distance (m)" } },
              yaxis: { title: { text: "Height (m)" }, rangemode: "tozero" },
            }}
            follow={followPath(c.t, c.x, c.y)}
          />
        </Graph>
        <Graph name="Height">
          <PlotlyChart
            title="Height against time"
            data={path.height}
            layout={{
              xaxis: { title: { text: "Time (s)" } },
              yaxis: { title: { text: "Height (m)" }, rangemode: "tozero" },
            }}
            follow={followTime}
          />
        </Graph>
        <Graph name="Velocity">
          <PlotlyChart
            title="Horizontal and vertical velocity against time (no air)"
            data={path.vel}
            layout={{
              xaxis: { title: { text: "Time (s)" } },
              yaxis: { title: { text: "Velocity (m/s)" } },
            }}
            follow={followTime}
          />
        </Graph>
      </GraphTabs>
    );
  }
  return null;
}

/** The moving trolley for a line case, or the flight of a projectile. */
export function kinematicsScene(
  r: FoundationsKinematicsResponse,
  previous: FoundationsKinematicsResponse | null,
) {
  if (r.line_curves) return <MotionLineScene key={r.metadata.run_id} curves={r.line_curves} />;
  const c = r.projectile_curves;
  const p = r.projectile;
  const m = r.setup;
  if (!c || !p || m.kind !== "projectile") return null;
  const drag = c.drag_t && c.drag_x && c.drag_y;
  const ref = drag
    ? {
        t: c.drag_t as number[],
        x: c.drag_x as number[],
        y: c.drag_y as number[],
        label: "with drag, main lab's solution (beyond IB)",
      }
    : { t: c.t, x: c.x, y: c.y, label: "the same path (no drag set)" };
  const old = previous?.projectile_curves;
  return (
    <ProjectileScene
      key={r.metadata.run_id}
      t={c.t}
      x={c.x}
      y={c.y}
      speed={c.vx.map((v, i) => Math.hypot(v, c.vy[i] as number))}
      refT={ref.t}
      refX={ref.x}
      refY={ref.y}
      referenceLabel={ref.label}
      ghostLabel={drag ? "with drag" : ""}
      bodyLabel="no air resistance, closed form (suvat)"
      launch={{
        speed: m.speed ?? 0,
        angle: m.angle_deg ?? 0,
        height: m.height ?? 0,
        gravity: m.g ?? 9.81,
      }}
      range={p.range}
      maxHeight={p.max_height}
      before={
        old
          ? {
              x: old.x,
              y: old.y,
              ...(previous.projectile ? { range: previous.projectile.range } : {}),
            }
          : null
      }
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

export function FoundationsKinematicsSummary({ result: r }: Props) {
  const f = (x: number, unit: string) => `${formatSig(x, 6)} ${unit}`;
  let rows: Row[] = [];
  if (r.line) {
    const l = r.line;
    rows = [
      ["Final velocity v = u + aT", f(l.v_end, "m/s"), FORMULA, SL],
      ["Displacement s = uT + ½aT²", f(l.s_end, "m"), FORMULA, SL],
      ["Distance travelled", f(l.distance, "m"), "formula (each side of the turn)", SL],
      [
        "Turns back at",
        l.turnaround_time == null ? "does not turn" : f(l.turnaround_time, "s"),
        "formula (v = 0)",
        SL,
      ],
      ["Average velocity s/T", f(l.average_velocity, "m/s"), FORMULA, SL],
      [
        "Area under the v-t graph",
        f(l.area_under_vt, "m"),
        "numerical (trapezoids; exact for a straight line)",
        SL,
      ],
      [
        "Gradient of the s-t graph at T/2",
        `${f(l.gradient_mid, "m/s")} (v = ${formatSig(l.v_mid, 6)} m/s)`,
        "numerical (central difference; exact for a parabola)",
        SL,
      ],
    ];
  } else if (r.projectile) {
    const p = r.projectile;
    rows = [
      ["Components u cos θ, u sin θ", `${f(p.ux, "m/s")}, ${f(p.uy, "m/s")}`, FORMULA, SL],
      ["Time of flight", f(p.time_of_flight, "s"), "formula (h + u_y t − ½gt² = 0)", SL],
      ["Range", f(p.range, "m"), FORMULA, SL],
      ["Highest point", `${f(p.max_height, "m")} at ${f(p.apex_time, "s")}`, FORMULA, SL],
      [
        "Landing speed and angle below horizontal",
        `${f(p.impact_speed, "m/s")} at ${formatSig(p.impact_angle_deg, 4)}°`,
        FORMULA,
        SL,
      ],
    ];
    if (p.drag_range != null && p.drag_time_of_flight != null && p.drag_max_height != null) {
      rows.push(
        [
          "With drag: range",
          f(p.drag_range, "m"),
          "main lab's linear-drag solution (landing time by a root-finder, near machine precision)",
          QUALITATIVE,
        ],
        [
          "With drag: time of flight, highest point",
          `${f(p.drag_time_of_flight, "s")}, ${f(p.drag_max_height, "m")}`,
          "main lab's linear-drag solution (highest point at its apex time)",
          QUALITATIVE,
        ],
      );
    }
  }
  return (
    <>
      <Table rows={rows} label="Kinematics results" />
      {r.notes.map((n) => (
        <p key={n} className="note" data-testid="run-note">
          <Maths text={n} />
        </p>
      ))}
      <CsvDownloads response={r} />
    </>
  );
}

export function FoundationsKinematicsValidation({ result }: Props) {
  return (
    <>
      <p className="note">
        <Badge text="Model identity, not a claim about real motion" /> These checks test the
        arithmetic and agreement with the main lab&apos;s projectile solution; the formulas are
        tested against exact fractions and hand-worked values in the test suite.
      </p>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function FoundationsKinematicsAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export const FoundationsKinematicsCharts = memo(ChartsView);
