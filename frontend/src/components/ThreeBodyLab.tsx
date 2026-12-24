"use client";

import type { Data } from "plotly.js";

import {
  type FigureEightResponse,
  listFigureEightPresets,
  simulateFigureEight,
} from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { FIGURE_EIGHT_FIELDS } from "@/lib/physics/fields";
import { FIGURE_EIGHT_LESSON } from "@/lib/lessons/labPhysics";
import { noTinyTurn } from "@/lib/workspace/readings";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { type ResultRow, SettingsLab } from "./SettingsLab";
import { FigureEightScene } from "./animation/FigureEightScene";

const NUMERICAL = "numerical solution";
/** As MISFIT_LIMIT in the backend's three_body/model.py, in % of the size. */
const OFF_THE_EIGHT = 25;

const scene = (r: FigureEightResponse) => <FigureEightScene key={r.metadata.run_id} result={r} />;

function charts(r: FigureEightResponse) {
  const { curves: c, motion: m } = r;
  const time = { title: { text: "Time (years)" } };
  const line = (y: readonly number[], name: string) => ({ x: c.t, y, name, mode: "lines" });
  // Past the last loop on the eight, "how far it has turned" means nothing.
  const kept = c.loop.slice(0, m.loops_on_the_eight);
  const turn = c.turn.slice(0, m.loops_on_the_eight);
  const loops = { title: { text: "Loop" }, range: [0, r.loops + 0.5] };
  return (
    <GraphTabs>
      {c.loop.length > 0 && (
        <Graph name="Shape">
          <PlotlyChart
            title="Distance from a figure eight in each loop"
            data={
              [
                { x: c.loop, y: c.misfit, name: "Furthest star", mode: "lines+markers" },
                {
                  x: [0, r.loops + 0.5],
                  y: [OFF_THE_EIGHT, OFF_THE_EIGHT],
                  name: "Above this it has left the eight",
                  mode: "lines",
                  line: { dash: "dash" },
                },
              ] as Data[]
            }
            layout={{
              xaxis: loops,
              yaxis: {
                title: { text: "Distance from the eight (% of its size)" },
                rangemode: "tozero",
              },
            }}
          />
        </Graph>
      )}
      {kept.length > 0 && (
        <Graph name="Turn">
          <PlotlyChart
            title="How far the figure eight has turned"
            data={
              [{ x: kept, y: turn, name: "Turn of the eight", mode: "lines+markers" }] as Data[]
            }
            layout={{
              xaxis: loops,
              yaxis: {
                title: { text: "Turn, anticlockwise (°)" },
                // The perfect eight turns by a billionth of a degree: that is a flat line.
                ...(turn.every((v) => Math.abs(v) < 1) && { range: [-5, 5] }),
              },
            }}
          />
        </Graph>
      )}
      <Graph name="Closest two">
        <PlotlyChart
          title="Distance between the closest two stars against time"
          data={[line(c.closest, "Closest two stars")] as Data[]}
          layout={{
            xaxis: time,
            yaxis: { title: { text: "Distance (au)" }, rangemode: "tozero" },
          }}
        />
      </Graph>
      <Graph name="Energy">
        <PlotlyChart
          title="Energy against time"
          data={
            [
              line(c.kinetic, "Kinetic"),
              line(c.potential, "Potential"),
              line(
                c.kinetic.map((k, i) => k + c.potential[i]!),
                "Total",
              ),
            ] as Data[]
          }
          layout={{
            xaxis: time,
            yaxis: { title: { text: "Energy (total energy = −1)" } },
          }}
        />
      </Graph>
    </GraphTabs>
  );
}

const ENDINGS = {
  completed: "All the loops asked for",
  flew_apart: "A star went five sizes from the middle",
  too_close: "Two stars nearly hit each other",
  unpredictable: "Two calculations of the paths no longer agree",
} as const;

function rows({ motion: m }: FigureEightResponse): ResultRow[] {
  const f = (v: number, unit: string) => `${formatSig(v, 6)} ${unit}`;
  return [
    ["Time for one loop", f(m.period, "years"), "known figure eight, scaled by Kepler's third law"],
    [
      "Loops on the figure eight",
      `${m.loops_on_the_eight} of ${formatSig(m.loops_followed, 3)}`,
      NUMERICAL,
    ],
    [
      "Turn of the figure eight",
      m.turned == null ? "—" : `${formatSig(noTinyTurn(m.turned), 3)}°`,
      NUMERICAL,
    ],
    ["Closest two stars came", f(m.closest, "au"), NUMERICAL],
    ["Fastest star", f(m.top_speed, "km/s"), NUMERICAL],
    ["Time followed", f(m.followed, "years"), NUMERICAL],
    ["Why it stopped", ENDINGS[m.ending], NUMERICAL],
  ];
}

export function ThreeBodyLab() {
  return (
    <SettingsLab
      model="physics.three_body.figure_eight"
      fields={FIGURE_EIGHT_FIELDS}
      legend="Three stars"
      simulate={simulateFigureEight}
      listPresets={listFigureEightPresets}
      lesson={FIGURE_EIGHT_LESSON}
      tryThis={TRY_THIS.figureEight}
      scene={scene}
      charts={charts}
      rows={rows}
      placeholder="Press Run to set the three stars going."
    />
  );
}
