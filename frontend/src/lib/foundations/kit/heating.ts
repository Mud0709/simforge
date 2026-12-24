/** IB Foundations P7: heating and changes of phase (Physics B.1). */
import { spec } from "@/lib/fields";
import { percent } from "@/lib/workspace/answers/words";
import { COLOURS, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.heating"];
const S = "HeatingRequest";
const DOING = {
  solid: "a solid",
  melting: "melting",
  liquid: "a liquid",
  boiling: "boiling",
  gas: "a gas",
} as const;
const STAGE = {
  solid: "Warming the solid",
  melting: "Melting",
  liquid: "Warming the liquid",
  boiling: "Boiling",
  gas: "Warming the gas",
} as const;

function answer({ parameters: p, result: r }: R): string {
  const phases = r.stages.map((s) => s.phase);
  const places = [
    ...(phases.includes("melting") ? [`melts at ${whole(p.melting_point!)} °C`] : []),
    ...(phases.includes("boiling") ? [`boils at ${whole(p.boiling_point!)} °C`] : []),
  ];
  const now =
    `After ${whole(p.time!)} s it is ${DOING[r.phase]} at ${whole(r.temperature)} °C` +
    (r.changed === null
      ? "."
      : `, with ${percent(r.changed)} of it ${r.phase === "melting" ? "melted" : "turned to gas"}.`);
  return places.length === 0
    ? `The temperature doesn't stop rising here: the sample starts as a gas, so all the energy makes its particles faster. ${now}`
    : `The temperature stops rising while the sample ${places.join(" and while it ")}. There the energy pulls its particles apart instead of making them faster. ${now}`;
}

const capacity = (name: string, label: string) => spec(S, name, label, "J/(kg·K)");

export const heating: KitModule<R> = {
  groups: [
    {
      legend: "The sample",
      fields: [
        spec(S, "mass", "Mass", "kg", {
          slider: { min: 0.1, max: 3, step: 0.1 },
          letter: "m",
          plain: "How much there is to heat.",
        }),
        spec(S, "start_temperature", "Starting temperature", "°C", {
          slider: { min: -50, max: 120, step: 1 },
          letter: "T",
          plain: "How cold it is at the start. Below 0 °C water is ice.",
        }),
      ],
    },
    {
      legend: "The heater",
      fields: [
        spec(S, "power", "Power", "W", {
          slider: { min: 100, max: 3000, step: 50 },
          letter: "P",
          plain: "How much energy the heater gives every second.",
        }),
        spec(S, "time", "Time", "s", {
          slider: { min: 0, max: 2000, step: 10 },
          letter: "t",
          plain: "How long the heater stays on.",
        }),
      ],
    },
    {
      legend: "The material (water at the start)",
      more: true,
      fields: [
        spec(S, "melting_point", "Melting point", "°C"),
        spec(S, "boiling_point", "Boiling point", "°C"),
        capacity("solid_capacity", "Heat capacity of the solid"),
        capacity("liquid_capacity", "Heat capacity of the liquid"),
        capacity("gas_capacity", "Heat capacity of the gas"),
        spec(S, "fusion_heat", "Latent heat of fusion", "J/kg"),
        spec(S, "vaporisation_heat", "Latent heat of vaporisation", "J/kg"),
      ],
    },
  ],
  tryThis: [
    "Find the time when all the ice has just melted.",
    "Double the power. Which parts of the graph change, and which stay?",
    "Why does boiling take so much longer than melting? Compare the two latent heats.",
    "Double the mass. What happens to the two flat parts?",
  ],
  before: "Set the heater and run. The temperature over time appears here.",
  readings: ({ result: r }) => {
    const flat = (phase: string) => r.stages.find((s) => s.phase === phase);
    const [melt, boil] = [flat("melting"), flat("boiling")];
    const lasts = (s: typeof melt) =>
      s?.ends == null ? "does not happen" : `${whole(s.ends - s.starts)} s`;
    return {
      items: [
        { label: "Temperature at the end", value: r.temperature, unit: "°C" },
        { label: "Energy supplied", value: r.energy / 1000, unit: "kJ" },
        { label: "Melting takes", value: lasts(melt) },
        { label: "Boiling takes", value: lasts(boil) },
      ],
      how: "From Q = mcΔT and Q = mL, with no heat lost",
    };
  },
  answer,
  marks: [
    {
      chart: "Temperature",
      phrase: /melts at [\d.,−]+ °C/,
      trace: "Melting and boiling",
      at: () => 0,
    },
    {
      chart: "Temperature",
      phrase: /boils at [\d.,−]+ °C/,
      trace: "Melting and boiling",
      at: (c) => c.x.length - 1,
    },
    { chart: "Temperature", phrase: /boils at [\d.,−]+ °C/, trace: "Boiling", at: () => 0 },
    { chart: "Temperature", phrase: /After [\d.,]+ s/, trace: "End of the heating", at: () => 0 },
  ],
  charts: (r) => [
    {
      tab: "Temperature",
      title: "Temperature over time",
      data: traces(r.lines, {
        curve: { kind: "line", colour: COLOURS.orange },
        flat: { kind: "dots", colour: COLOURS.blue },
        now: { kind: "dots", colour: COLOURS.purple },
      }),
      layout: {
        xaxis: { title: { text: "Time (s)" }, rangemode: "tozero" },
        yaxis: { title: { text: "Temperature (°C)" } },
      },
    },
  ],
  tables: ({ result: r }) => [
    {
      title: "Each stage",
      columns: ["Energy (J)", "Starts (s)", "Ends (s)"],
      rows: r.stages.map(
        (s) =>
          [
            STAGE[s.phase],
            s.ends === null ? "no end" : s.energy,
            s.starts,
            s.ends ?? "no end",
          ] as const,
      ),
    },
  ],
};
