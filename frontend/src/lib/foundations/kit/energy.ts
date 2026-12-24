/** IB Foundations P4: work, energy and power (Physics A.3). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { percent } from "@/lib/workspace/answers/words";
import { choice, COLOURS, distinct, traces, whole } from "./build";
import type { ChartSpec, FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.energy"];
const S = "EnergyRequest";
const joules = (v: number, sig = 3) => `${whole(v, sig)} J`;
const onTrack = (v: FormValues) => v.situation === "track";
const withMotor = (v: FormValues) => v.situation === "motor";

function answer({ parameters: p, result: { track: t, motor: m } }: R): string {
  if (m) {
    const [used, useful, wasted] = distinct(
      [m.input_energy, m.useful_energy, m.wasted_energy],
      joules,
    ) as [string, string, string];
    return m.wasted_energy < 1e-9 * m.input_energy
      ? `All ${used} the motor takes in goes into lifting the load. Real motors always waste some as heat and sound.`
      : `The energy goes two ways: of the ${used} the motor takes in, ${useful} lifts the load and ${wasted} is wasted as heat and sound. That is an efficiency of ${percent(m.efficiency)}.`;
  }
  if (!t) return "";
  const [start, moving, heat, high] = distinct(
    [t.start_energy, t.kinetic, t.thermal, t.potential],
    joules,
  ) as [string, string, string, string];
  if (t.outcome === "never_starts")
    return `The energy goes nowhere: all ${start} stays stored as height. The resistance is as strong as the pull of the slope at the start, so nothing moves.`;
  if (t.outcome === "stops")
    return (
      `The ride stops before the end, with no movement energy left. After ${whole(t.path_length)} m of track, ${heat} has become heat and sound, ` +
      `and ${high} is still stored as height. ` +
      (t.rolls_back
        ? "The slope is steep enough there to pull it back the way it came."
        : "The resistance is strong enough to hold it there.")
    );
  const [fast, faster] = distinct([t.end_speed, t.speed_without_resistance]) as [string, string];
  return p.resistance === 0
    ? `All the energy goes into movement: ${start} at the start becomes a speed of ${fast} m/s at the bottom. With no resistance the shape of the track makes no difference.`
    : `The energy goes two ways: of the ${start} at the start, ${moving} becomes movement and ${heat} becomes heat and sound. That leaves ${fast} m/s at the bottom instead of ${faster} m/s.`;
}

const last = (c: { x: readonly unknown[] }) => c.x.length - 1;

/** A Sankey diagram: the width of each arrow is its share of the energy taken in. */
function sankey(efficiency: number): ChartSpec {
  const useful = 100 * efficiency;
  const [head, lost] = [6, 100 - useful];
  const arrow = (name: string, colour: string, x: number[], y: number[]) => ({
    x,
    y,
    name,
    mode: "lines" as const,
    fill: "toself" as const,
    fillcolor: colour,
    line: { width: 0 },
    hoverinfo: "skip" as const,
  });
  // The wasted part bends down in a quarter circle; its outside starts at the bottom, 0.
  const [inner, scale] = [8, 0.42]; // of the bend, and of one % across to one % up
  const bend = (radius: number, down: boolean) =>
    Array.from({ length: 21 }, (_, i) => {
      const a = ((down ? i : 20 - i) / 20) * (Math.PI / 2);
      return [40 + scale * radius * Math.sin(a), radius * Math.cos(a) - inner] as const;
    });
  const [outside, inside] = [bend(inner + lost, true), bend(inner, false)];
  const right = 40 + scale * (inner + lost);
  const left = 40 + scale * inner;
  const tip = scale * head;
  const down = [
    [0, lost],
    ...outside,
    [right, -24],
    [right + tip, -24],
    [(left + right) / 2, -40],
    [left - tip, -24],
    [left, -24],
    ...inside,
    [0, 0],
  ] as const;
  return {
    tab: "Sankey",
    title: "Where the energy goes",
    data: [
      ...(useful > 0
        ? [
            arrow(
              `Useful: ${percent(efficiency, 3)}`,
              COLOURS.blue,
              [0, 110, 110, 122, 110, 110, 0],
              [100, 100, 100 + head, 100 - useful / 2, lost - head, lost, lost],
            ),
          ]
        : []),
      ...(lost > 0
        ? [
            arrow(
              `Wasted as heat and sound: ${percent(1 - efficiency, 3)}`,
              COLOURS.orange,
              down.map(([x]) => x),
              down.map(([, y]) => y),
            ),
          ]
        : []),
    ],
    layout: {
      xaxis: { visible: false, range: [-2, 126] },
      yaxis: {
        title: { text: "Energy taken in (%)" },
        range: [-46, 110],
        tickvals: [0, 25, 50, 75, 100],
        zeroline: false,
      },
    },
    note: "A Sankey diagram: the wider the arrow, the more energy. Read both widths at the left edge.",
  };
}

export const energy: KitModule<R> = {
  groups: [
    {
      legend: "What moves",
      fields: [
        choice(
          S,
          "situation",
          "Situation",
          {
            track: "A ride down a track",
            motor: "A motor lifting a load",
          },
          "Change height into speed, or lift something with a motor.",
        ),
        {
          field: choice(
            S,
            "shape",
            "Track",
            {
              straight: "Straight slope",
              steep_start: "Steep at the start",
              dip_and_hill: "A dip and a hill",
            },
            "The way down. Every track starts at the same height.",
          ),
          when: onTrack,
        },
        spec(S, "mass", "Mass", "kg", {
          slider: { min: 0.5, max: 20, step: 0.5 },
          letter: "m",
          plain: "How much matter it has.",
        }),
        spec(S, "height", "Height", "m", {
          slider: { min: 1, max: 20, step: 0.5 },
          letter: "h",
          plain: "How high it starts, or how far the motor lifts it.",
        }),
      ],
    },
    {
      legend: "What takes or gives energy",
      fields: [
        {
          field: spec(S, "resistance", "Resistive force", "N", {
            slider: { min: 0, max: 20, step: 0.5 },
            letter: "F",
            plain: "Friction and air holding it back. It turns motion into heat.",
          }),
          when: onTrack,
        },
        {
          field: spec(S, "start_speed", "Starting speed", "m/s", {
            slider: { min: 0, max: 15, step: 0.5 },
            letter: "u",
            plain: "How fast it is already going at the top.",
          }),
          when: onTrack,
        },
        {
          field: spec(S, "input_power", "Power taken in", "W", {
            slider: { min: 25, max: 500, step: 5 },
            letter: "P",
            plain: "How much energy the motor takes in every second.",
          }),
          when: withMotor,
        },
        {
          field: spec(S, "time", "Time to lift it", "s", {
            slider: { min: 1, max: 20, step: 0.5 },
            letter: "t",
            plain: "How long the lift takes.",
          }),
          when: withMotor,
        },
      ],
    },
    {
      legend: "More settings",
      more: true,
      fields: [
        { field: spec(S, "length", "Track length along the ground", "m"), when: onTrack },
        spec(S, "gravity", "Gravity g", "N/kg"),
      ],
    },
  ],
  tryThis: (v) =>
    v.situation === "motor"
      ? [
          "Lift the load in half the time with the same power. What happens to the efficiency?",
          "Double the mass. How much more energy is useful?",
          "What is the least power that could lift it in this time?",
        ]
      : [
          "Set the resistive force to 0 and change the track. Does the speed at the bottom change?",
          "Find the resistive force that just stops it on the hill.",
          "Double the mass. What happens to the energy, and to the speed at the bottom?",
        ],
  before: "Choose a situation and run. The energy at every point appears here.",
  readings: ({ result: { track: t, motor: m } }) => ({
    items: t
      ? [
          { label: "Speed at the end", value: t.end_speed, unit: "m/s" },
          { label: "Kinetic energy at the end", value: t.kinetic, unit: "J" },
          { label: "Turned into heat and sound", value: t.thermal, unit: "J" },
          { label: "Distance along the track", value: t.path_length, unit: "m" },
        ]
      : [
          { label: "Efficiency", value: percent(m?.efficiency ?? 0, 3) },
          { label: "Useful energy", value: m?.useful_energy ?? 0, unit: "J" },
          { label: "Wasted energy", value: m?.wasted_energy ?? 0, unit: "J" },
          { label: "Useful power", value: m?.useful_power ?? 0, unit: "W" },
        ],
    how: t ? "From energy conservation along the track" : "From exact formulas",
  }),
  answer,
  marks: [
    {
      chart: "Energy along",
      phrase: /start, [\d.,]+ J becomes movement/,
      trace: "Kinetic",
      at: last,
    },
    {
      chart: "Energy along",
      phrase: /[\d.,]+ J (?:becomes|has become) heat/,
      trace: "Heat",
      at: last,
    },
    { chart: "Energy along", phrase: /[\d.,]+ J is still stored/, trace: "Potential", at: last },
    { chart: "Energy over", phrase: /[\d.,]+ J the motor takes in/, trace: "Taken in", at: last },
    { chart: "Energy over", phrase: /[\d.,]+ J lifts the load/, trace: "Useful", at: last },
  ],
  charts: (r) =>
    r.result.track
      ? [
          {
            tab: "Energy",
            title: "Energy along the track",
            data: traces(r.lines, {
              kinetic: { kind: "line", colour: COLOURS.blue },
              potential: { kind: "line", colour: COLOURS.green },
              thermal: { kind: "line", colour: COLOURS.orange },
              end: { kind: "dots", colour: INK },
            }),
            layout: {
              xaxis: { title: { text: "Distance along the ground (m)" }, rangemode: "tozero" },
              yaxis: { title: { text: "Energy (J)" }, rangemode: "tozero" },
            },
            names: { Kinetic: "Kinetic", Potential: "Potential", "Heat and sound": "Heat" },
            note: "At every point the three add up to the energy at the start.",
          },
        ]
      : [
          {
            tab: "Energy",
            title: "Energy over time",
            data: traces(r.lines, {
              input: { kind: "line", colour: COLOURS.orange },
              useful: { kind: "line", colour: COLOURS.blue },
              end: { kind: "dots", colour: INK },
            }),
            layout: {
              xaxis: { title: { text: "Time (s)" }, rangemode: "tozero" },
              yaxis: { title: { text: "Energy (J)" }, rangemode: "tozero" },
            },
            names: { "Taken in": "Taken in", "Useful: lifts the load": "Useful" },
            note: "The steepness of each line is a power. The gap between them is wasted.",
          },
          sankey(r.result.motor!.efficiency),
        ],
  tables: ({ parameters: p, result: { track: t, motor: m } }) =>
    t
      ? [
          {
            title: "Energy",
            columns: ["At the start (J)", "At the end (J)"],
            rows: [
              ["Kinetic", p.mass! * p.start_speed! ** 2 * 0.5, t.kinetic],
              ["Potential", p.mass! * p.gravity! * p.height!, t.potential],
              ["Heat and sound", 0, t.thermal],
              ["Total", t.start_energy, t.kinetic + t.potential + t.thermal],
            ],
          },
          {
            title: "The ride",
            columns: ["Value"],
            rows: [
              ["Distance along the track (m)", t.path_length],
              ["Height where it ends (m)", t.end_height],
              ["Speed where it ends (m/s)", t.end_speed],
              ["Speed at the bottom with no resistance (m/s)", t.speed_without_resistance],
              ["Time taken (s, numerical)", t.times.at(-1) ?? 0],
            ],
          },
        ]
      : m
        ? [
            {
              title: "The lift",
              columns: ["Value"],
              rows: [
                ["Energy taken in (J)", m.input_energy],
                ["Useful energy (J)", m.useful_energy],
                ["Wasted energy (J)", m.wasted_energy],
                ["Useful power (W)", m.useful_power],
                ["Efficiency", percent(m.efficiency, 3)],
                ["Force needed (N)", m.force],
                ["Lifting speed (m/s)", m.speed],
              ],
            },
          ]
        : [],
};
