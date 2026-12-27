/** IB Foundations P19: the greenhouse effect (Physics B.2). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { COLOURS, near, traces } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.greenhouse"];
const S = "GreenhouseRequest";
const ZERO = 273.15;
/** Kelvin with the same temperature in °C: "288 K (14.9 °C)". */
export const warm = (k: number) =>
  `${num(k)} K (${num(k - ZERO, k - ZERO < 10 && k - ZERO > -99.5 ? 2 : 3)} °C)`;

function answer({ parameters: p, result: r }: R): string {
  const [from, to] = [p.start_temperature!, r.surface_temperature];
  const moves = near(from, to)
    ? "The ground starts in balance and stays"
    : `The ground ${to > from ? "warms" : "cools"} until it settles`;
  const balance = "There it gives off as much energy as it takes in.";
  if (p.absorbed === 0)
    return `${moves} at ${warm(to)}. ${balance} Without greenhouse gases all of its infrared goes straight to space.`;
  const [bare, more] = [warm(r.without_gases), num(r.warming)];
  return `${moves} at ${warm(to)}. ${balance} Without greenhouse gases that would happen at ${bare}, so they make it ${more} K warmer.`;
}

export const greenhouse: KitModule<R> = {
  groups: [
    {
      legend: "The sunlight",
      fields: [
        spec(S, "solar_constant", "Solar constant", "W/m²", {
          slider: { min: 500, max: 3000, step: 1 },
          letter: "S",
          plain: "Sunlight on each square metre that faces the Sun. Earth gets 1361, Mars 590.",
        }),
        spec(S, "albedo", "Albedo", "", {
          slider: { min: 0, max: 0.9, step: 0.01 },
          letter: "a",
          plain: "The share that clouds, ice and sand send back. Fresh snow has about 0.8.",
        }),
      ],
    },
    {
      legend: "The atmosphere",
      fields: [
        spec(S, "absorbed", "Infrared absorbed by gases", "%", {
          slider: { min: 0, max: 100, step: 1 },
          letter: "e",
          plain: "Of what the ground sends out. More greenhouse gas means a larger share.",
        }),
        spec(S, "start_temperature", "Temperature at the start", "K", {
          slider: { min: 200, max: 350, step: 1 },
          letter: "T₀",
          plain: "0 °C is 273 K. Today's average is 288 K.",
        }),
      ],
    },
    {
      legend: "How slowly it warms",
      more: true,
      fields: [
        spec(S, "water_depth", "Depth of water that warms up", "m", {
          slider: { min: 5, max: 200, step: 5 },
          plain: "More water takes longer. It doesn't change where the temperature ends.",
        }),
      ],
    },
  ],
  tryThis: [
    "Set the infrared absorbed to 0. Would Earth still have oceans?",
    "Start at 288 K and absorb 80% instead of 78%. How much warmer does it get?",
    "All ice melts and the albedo falls to 0.25. What does that do?",
    "Can you cancel the warming of 80% with a different albedo?",
  ],
  before: "Choose the sunlight and the atmosphere, then run. The energy flows appear here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Temperature of the ground", value: r.surface_temperature, unit: "K" },
      { label: "Without greenhouse gases", value: r.without_gases, unit: "K" },
      { label: "Sent back by the gases", value: r.sent_back, unit: "W/m²" },
      { label: "Sunlight absorbed", value: r.sunlight_absorbed, unit: "W/m²" },
    ],
    how: "Exact formulas",
    about: { water_depth: "How long it takes, on the graph" },
  }),
  answer,
  marks: [
    {
      chart: "Temperature of the ground over time",
      phrase: /at [\d.]+ K \([−\d.]+ °C\)/,
      trace: "Temperature of the ground",
      at: (line) => line.x.length - 1,
    },
  ],
  charts: ({ lines, result: r }) => {
    const reached = Math.max(...lines.find((l) => l.id === "by_share")!.y);
    return [
      {
        tab: "Over time",
        title: "Temperature of the ground over time",
        data: traces(lines, {
          time: { kind: "line", colour: COLOURS.orange },
          end: { kind: "line", colour: COLOURS.grey, dash: "dot" },
          bare: { kind: "line", colour: COLOURS.blue, dash: "dash" },
        }),
        layout: {
          xaxis: { title: { text: "Time (years)" }, rangemode: "tozero" },
          yaxis: { title: { text: "Temperature (K)" } },
        },
        note: `90% of the change is done after ${num(r.settling_time)} years. The slower it comes, the closer it is to balance.`,
      },
      {
        tab: "More gas",
        title: "Final temperature for each share absorbed",
        data: traces(lines, {
          by_share: { kind: "line", colour: COLOURS.orange },
          here: { kind: "dots", colour: INK },
        }),
        layout: {
          xaxis: { title: { text: "Infrared absorbed by gases (%)" }, range: [0, 101] },
          yaxis: {
            title: { text: "Temperature of the ground (K)" },
            range: [r.without_gases * 0.98, reached * 1.02],
          },
        },
        note: "With one layer of atmosphere the ground can become 19% hotter at most, in kelvin. Many layers can do more: Venus is at 737 K.",
      },
    ];
  },
  tables: ({ parameters: p, result: r }) => [
    {
      title: "Energy in and out, for each square metre of the planet",
      columns: ["W/m²"],
      rows: [
        ["Sunlight, averaged over the globe (S ÷ 4)", r.average_sunlight],
        ["Scattered back (albedo)", r.reflected],
        ["Absorbed by the ground", r.sunlight_absorbed],
        ["Infrared from the ground (σT⁴)", r.ground_emits],
        ["Of that, straight to space", r.straight_out],
        ["Of that, absorbed by gases", r.gases_absorb],
        ["Sent back down by them", r.sent_back],
        ["Sent up by them", r.sent_back],
      ],
    },
    {
      title: "Temperatures",
      columns: ["K", "°C"],
      rows: [
        ["Ground", r.surface_temperature, r.surface_temperature - ZERO],
        ["Ground without greenhouse gases", r.without_gases, r.without_gases - ZERO],
        [
          "Atmosphere",
          r.atmosphere_temperature ?? "none",
          r.atmosphere_temperature === null ? "none" : r.atmosphere_temperature - ZERO,
        ],
        ["Start", p.start_temperature!, p.start_temperature! - ZERO],
      ],
    },
    {
      title: "The planet seen from space",
      columns: ["Value"],
      rows: [
        ["Albedo", r.albedo_of_all],
        ["Emissivity, for the temperature of its ground", r.planet_emissivity],
      ],
    },
  ],
};
