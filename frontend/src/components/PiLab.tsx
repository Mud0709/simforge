"use client";

import type { Data } from "plotly.js";

import { listPiPresets, type PiResponse, simulatePi } from "@/lib/api/client";
import { sampleIndexAt } from "@/lib/animation/timeline";
import { formatSig } from "@/lib/format";
import { PI_FIELDS } from "@/lib/physics/fields";
import { PI_LESSON } from "@/lib/lessons/labPhysics";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { type ResultRow, SettingsLab } from "./SettingsLab";
import { PiScene, frameTimes } from "./animation/PiScene";

const COUNTED = "counted from exact motion between collisions";

const scene = (r: PiResponse) => <PiScene key={r.metadata.run_id} result={r} />;

function charts(r: PiResponse) {
  const { frames: f, circle: c } = r;
  const clock = frameTimes(f.t.length);
  return (
    <GraphTabs>
      <Graph name="Count">
        <PlotlyChart
          title="Collisions so far against time"
          data={
            [
              { x: f.t, y: f.count, name: "Collisions", mode: "lines", line: { shape: "hv" } },
            ] as Data[]
          }
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Number of collisions" }, rangemode: "tozero" },
          }}
          follow={({ tau }) => ({ x: f.t[sampleIndexAt(clock, tau)]! })}
        />
      </Graph>
      <Graph name="Circle of speeds">
        <PlotlyChart
          title="Both speeds after each collision, on one circle"
          data={
            [
              {
                x: c.big,
                y: c.small,
                name: c.every > 1 ? `Every ${c.every}th collision` : "After each collision",
                mode: "lines+markers",
                line: { width: 1 },
                marker: { size: 5 },
              },
            ] as Data[]
          }
          height={440}
          layout={{
            xaxis: { title: { text: "Big block's speed (scaled)" }, range: [-1.1, 1.1] },
            yaxis: {
              title: { text: "Small block's speed (scaled)" },
              range: [-1.1, 1.1],
              scaleanchor: "x",
            },
          }}
        />
        <p className="note">
          Each speed is multiplied by √ of its block&apos;s mass, then scaled so the run starts at
          −1. The square of a point&apos;s distance from the middle is then the kinetic energy, so
          keeping it means staying on the circle. The run ends where the big block moves away faster
          than the small one.
        </p>
      </Graph>
    </GraphTabs>
  );
}

function rows(r: PiResponse): ResultRow[] {
  const f = (v: number, unit: string) => `${formatSig(v, 6)} ${unit}`;
  const n = (v: number) => v.toLocaleString("en");
  return [
    ["Collisions", n(r.collisions), COUNTED],
    ["Between the blocks", n(r.block_collisions), COUNTED],
    ["With the wall", n(r.wall_collisions), COUNTED],
    ["Count from the angle formula ⌈π/arctan√(m/M)⌉ − 1", n(r.formula), "formula (proved)"],
    ["First digits of π", n(Number(r.pi_digits)), "known value"],
    ["Big block's mass ÷ small block's", n(r.mass_ratio), "input (100 to the power digits − 1)"],
    ["Last collision", f(r.last_collision, "s"), COUNTED],
    ["Smallest gap left for the small block", f(r.closest, "m"), COUNTED],
    ["Small block's speed at the end", f(r.v_small_end, "m/s"), COUNTED],
    ["Big block's speed at the end", f(r.v_big_end, "m/s"), COUNTED],
  ];
}

export function PiLab() {
  return (
    <SettingsLab
      model="physics.collisions.pi"
      fields={PI_FIELDS}
      legend="Blocks"
      simulate={simulatePi}
      listPresets={listPiPresets}
      lesson={PI_LESSON}
      tryThis={TRY_THIS.piCollisions}
      scene={scene}
      charts={charts}
      rows={rows}
      placeholder="Send the big block in and count the collisions."
    />
  );
}
