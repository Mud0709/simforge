"use client";

import type { Data } from "plotly.js";

import { listPendulumPresets, type PendulumResponse, simulatePendulum } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { PENDULUM_FIELDS } from "@/lib/physics/fields";
import { PENDULUM_LESSON } from "@/lib/lessons/labPhysics";
import { followTime } from "@/lib/workspace/follow";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { type ResultRow, SettingsLab } from "./SettingsLab";
import { PendulumScene } from "./animation/PendulumScene";

const FORMULA = "formula";
const EXACT = "formula (elliptic integral), checked by integration";

const scene = (r: PendulumResponse) => (
  <PendulumScene
    key={r.metadata.run_id}
    t={r.curves.t}
    theta={r.curves.theta}
    speed={r.curves.speed}
    other={{ theta: r.curves.theta_small, label: "where the small-swing formula puts it" }}
    caption="The arrow is the bob's velocity."
  />
);

function charts(r: PendulumResponse) {
  const { curves: c, period_curve: p } = r;
  const line = (y: readonly number[], name: string, dash?: string) =>
    ({ x: c.t, y, name, mode: "lines", line: { dash } }) as Data;
  return (
    <GraphTabs>
      <Graph name="Angle">
        <PlotlyChart
          title="Angle against time"
          data={[line(c.theta, "Real swing"), line(c.theta_small, "Small-swing formula", "dash")]}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Angle from straight down (°)" } },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="Period">
        <PlotlyChart
          title="Time for one swing against release angle"
          data={
            [
              { x: p.theta0_deg, y: p.period, name: "Real swing", mode: "lines" },
              {
                x: [0, 180],
                y: [r.pendulum.small_angle_period, r.pendulum.small_angle_period],
                name: "Small-swing formula",
                mode: "lines",
                line: { dash: "dash" },
              },
              {
                x: [r.theta0_deg],
                y: [r.pendulum.period],
                name: "This swing",
                mode: "markers",
                marker: { size: 11 },
              },
            ] as Data[]
          }
          layout={{
            xaxis: { title: { text: "Release angle (°)" }, range: [0, 180] },
            yaxis: { title: { text: "Time for one swing (s)" }, rangemode: "tozero" },
          }}
        />
      </Graph>
      <Graph name="Energy">
        <PlotlyChart
          title="Energy against time"
          data={[
            line(c.kinetic, "Kinetic energy"),
            line(c.potential, "Potential energy"),
            line(
              c.t.map(() => r.pendulum.energy),
              "Total energy",
            ),
          ]}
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

function rows({ pendulum: p }: PendulumResponse): ResultRow[] {
  const f = (v: number, unit: string) => `${formatSig(v, 6)} ${unit}`;
  return [
    ["Time for one swing", f(p.period, "s"), EXACT],
    ["Small-swing formula 2π√(l/g)", f(p.small_angle_period, "s"), "formula (approximation)"],
    ["Real swing ÷ small-swing formula", formatSig(p.period_ratio, 6), EXACT],
    ["Fastest speed, at the bottom", f(p.max_speed, "m/s"), "formula (energy)"],
    ["Release height above the bottom", f(p.max_height, "m"), FORMULA],
    ["Total energy, zero at the bottom", f(p.energy, "J"), FORMULA],
    ["Pull of the rod at the bottom", f(p.rod_force_bottom, "N"), FORMULA],
    ["Pull of the rod at release (negative: it pushes)", f(p.rod_force_release, "N"), FORMULA],
  ];
}

export function PendulumLab() {
  return (
    <SettingsLab
      model="physics.pendulum"
      fields={PENDULUM_FIELDS}
      legend="Pendulum"
      simulate={simulatePendulum}
      listPresets={listPendulumPresets}
      lesson={PENDULUM_LESSON}
      tryThis={TRY_THIS.pendulum}
      scene={scene}
      charts={charts}
      rows={rows}
      placeholder="Release the pendulum to see it swing beside the small-swing formula."
    />
  );
}
