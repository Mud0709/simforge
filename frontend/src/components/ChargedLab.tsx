"use client";

import type { Data } from "plotly.js";

import { type ChargedResponse, listChargedPresets, simulateCharged } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { CHARGED_FIELDS } from "@/lib/physics/fields";
import { CHARGED_LESSON } from "@/lib/lessons/labPhysics";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { type ResultRow, SettingsLab } from "./SettingsLab";
import { ChargedScene } from "./animation/ChargedScene";

const FORMULA = "formula";

const scene = (r: ChargedResponse) => <ChargedScene key={r.metadata.run_id} result={r} />;

function charts(r: ChargedResponse) {
  const { speed_curve: s, motion: m } = r;
  const against = (y: readonly number[], now: number, name: string) =>
    [
      { x: s.speed.map((v) => v / 1e6), y, name, mode: "lines" },
      {
        x: [r.speed / 1e6],
        y: [now],
        name: "This particle",
        mode: "markers",
        marker: { size: 11 },
      },
    ] as Data[];
  const speed = { title: { text: "Speed (million m/s)" } };
  return (
    <GraphTabs>
      <Graph name="Radius">
        <PlotlyChart
          title="Radius against speed"
          data={against(
            s.radius.map((v) => v * 1e3),
            m.radius * 1e3,
            "Radius",
          )}
          layout={{
            xaxis: speed,
            yaxis: { title: { text: "Radius of the circle (mm)" }, rangemode: "tozero" },
          }}
        />
      </Graph>
      <Graph name="Time for one circle">
        <PlotlyChart
          title="Time for one circle against speed"
          data={against(
            s.period.map((v) => v * 1e9),
            m.period * 1e9,
            "Time for one circle",
          )}
          layout={{
            xaxis: speed,
            yaxis: { title: { text: "Time for one circle (ns)" }, range: [0, 2e9 * m.period] },
          }}
        />
      </Graph>
    </GraphTabs>
  );
}

function rows({ motion: m }: ChargedResponse): ResultRow[] {
  const f = (v: number, unit: string) => `${formatSig(v, 6)} ${unit}`;
  return [
    ["Radius r = mv/(|q|B)", f(m.radius, "m"), FORMULA],
    ["Time for one circle T = 2πm/(|q|B)", f(m.period, "s"), FORMULA],
    ["Circles per second", f(m.frequency, "Hz"), FORMULA],
    ["Magnetic force |q|vB", f(m.force, "N"), FORMULA],
    ["Acceleration towards the centre v²/r", f(m.acceleration, "m/s²"), FORMULA],
    ["Kinetic energy, which never changes", f(m.kinetic_energy, "J"), FORMULA],
    ["Way round", m.direction, "from the signs of the charge and the field"],
    [
      "Mass missed by leaving out relativity",
      `${formatSig(m.mass_error * 100, 2)}%`,
      "formula (γ − 1)",
    ],
  ];
}

export function ChargedLab() {
  return (
    <SettingsLab
      model="physics.charged_particle"
      fields={CHARGED_FIELDS}
      legend="Particle and field (a positive field points out of the screen)"
      simulate={simulateCharged}
      listPresets={listChargedPresets}
      lesson={CHARGED_LESSON}
      tryThis={TRY_THIS.charged}
      scene={scene}
      charts={charts}
      rows={rows}
      placeholder="Send the particle into the field to see it turn."
    />
  );
}
