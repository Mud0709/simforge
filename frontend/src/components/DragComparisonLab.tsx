"use client";

import type { Data } from "plotly.js";

import {
  type DragComparisonResponse,
  listDragComparisonPresets,
  simulateDragComparison,
} from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { AIR } from "@/lib/physics/air";
import { COMPARISON_FIELDS } from "@/lib/physics/fields";
import { DRAG_COMPARISON_LESSON } from "@/lib/lessons/labPhysics";
import { followTime } from "@/lib/workspace/follow";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { type ResultRow, SettingsLab } from "./SettingsLab";
import { DragScene } from "./animation/DragScene";

const scene = (r: DragComparisonResponse) => <DragScene key={r.metadata.run_id} result={r} />;

function charts(r: DragComparisonResponse) {
  const { flights, force_curve: f } = r;
  const line = (air: keyof typeof AIR, x: readonly number[], y: readonly number[]) =>
    ({ x, y, name: AIR[air].name, mode: "lines", line: { color: AIR[air].colour } }) as Data;
  const spot = (air: keyof typeof AIR, x: number, y: number, name: string, symbol: string) =>
    ({
      x: [x],
      y: [y],
      name,
      mode: "markers",
      showlegend: false,
      marker: { size: 11, symbol, color: AIR[air].colour },
    }) as Data;
  const said = (air: keyof typeof AIR) => AIR[air].name.toLowerCase();
  return (
    <GraphTabs>
      <Graph name="Range">
        <PlotlyChart
          title="Range against launch angle"
          data={[
            ...flights.map((p) => line(p.air, r.angles, p.range_by_angle)),
            ...flights.map((p) => spot(p.air, r.launch_angle_deg, p.range, `This throw, ${said(p.air)}`, "circle")), // prettier-ignore
            ...flights.map((p) => spot(p.air, p.best_angle_deg, p.best_range, `Best angle, ${said(p.air)}`, "diamond")), // prettier-ignore
          ]}
          layout={{
            xaxis: { title: { text: "Launch angle (°)" }, range: [0, 90] },
            yaxis: { title: { text: "Range (m)" }, rangemode: "tozero" },
          }}
        />
        <p className="note">Dots: this throw. Diamonds: the angle that goes furthest.</p>
      </Graph>
      <Graph name="Drag">
        <PlotlyChart
          title="Drag against speed"
          data={[
            line("linear", f.speed, f.linear),
            line("quadratic", f.speed, f.quadratic),
            {
              x: [r.initial_speed],
              y: [r.drag_share],
              name: "At launch",
              mode: "markers",
              marker: { size: 11 },
            } as Data,
          ]}
          layout={{
            xaxis: { title: { text: "Speed (m/s)" } },
            yaxis: { title: { text: "Drag (multiples of the weight)" }, rangemode: "tozero" },
          }}
        />
      </Graph>
      <Graph name="Speed">
        <PlotlyChart
          title="Speed against time"
          data={flights.map((p) => line(p.air, p.t, p.speed))}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Speed (m/s)" }, rangemode: "tozero" },
          }}
          follow={followTime}
        />
      </Graph>
    </GraphTabs>
  );
}

const rows = (r: DragComparisonResponse): ResultRow[] =>
  r.flights.flatMap((p) => {
    const f = (v: number, unit: string) => `${formatSig(v, 6)} ${unit}`;
    const { name } = AIR[p.air];
    return [
      [`${name}: range`, f(p.range, "m"), p.method],
      [`${name}: time of flight`, f(p.flight_time, "s"), p.method],
      [`${name}: greatest height`, f(p.max_height, "m"), p.method],
      [`${name}: landing speed`, f(p.impact_speed, "m/s"), p.method],
      [`${name}: best angle`, f(p.best_angle_deg, "°"), "numerical search over the angle"],
    ];
  });

export function DragComparisonLab() {
  return (
    <SettingsLab
      model="physics.projectile.drag_comparison"
      fields={COMPARISON_FIELDS}
      legend="Throw"
      simulate={simulateDragComparison}
      listPresets={listDragComparisonPresets}
      lesson={DRAG_COMPARISON_LESSON}
      tryThis={TRY_THIS.dragComparison}
      scene={scene}
      charts={charts}
      rows={rows}
      placeholder="Throw the ball to see it fly through three kinds of air at once."
    />
  );
}
