/** IB Foundations P25: time dilation, length contraction and space-time diagrams (Physics A.5, HL). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, traces } from "./build";
import type { ChartSpec, FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.relativity"];
const S = "RelativityRequest";
const on = (journey: string) => (v: FormValues) => v.journey === journey;
const chance = (share: number) => (share < 1e-6 ? "practically none" : `${num(100 * share)}%`);

/** How much shorter the journey is on board, when three figures don't show it. */
function little(years: number): string {
  const days = years * 365.25;
  return days >= 1 ? `${num(days, 2)} days` : `${num(days * 24, 2)} hours`;
}

function answer({ parameters: p, result: r }: R): string {
  const [out, own] = [num(r.time_outside), num(r.time_inside)];
  if (p.journey === "muon") {
    const reach = `${chance(r.survive!)} of the muons reach the ground`;
    return own === out
      ? `The way down takes ${out} µs. This muon is too slow for relativity to matter, and ${reach}.`
      : `The way down takes ${out} µs, but for the muon only ${own} µs pass. ${r.survive! < 1e-6 ? "Even so, practically none of the muons reach the ground before they decay." : `So ${reach} before they decay. Without relativity it would be ${chance(r.survive_simple!)}.`}`;
  }
  const earth = `On Earth's clocks the journey takes ${out} years.`;
  return own === out
    ? `${earth} On board it is ${little(r.time_outside - r.time_inside)} shorter, because moving clocks run slow. At this speed that hardly shows.`
    : `${earth} On board only ${own} years pass, because for the crew the way is only ${num(r.distance_inside)} light years long. They see space rush past, and what moves is shorter.`;
}

export const relativity: KitModule<R> = {
  groups: [
    {
      legend: "The journey",
      fields: [
        choice(
          S,
          "journey",
          "Who travels",
          { ship: "A ship, from Earth to a star", muon: "A muon, down through the air" },
          "The ship is a thought experiment. The muons are real and have been counted.",
        ),
        spec(S, "speed", "Speed", "c", {
          slider: { min: 0.01, max: 0.999, step: 0.001 },
          letter: "v",
          plain: "As a share of the speed of light. Nothing with mass reaches 1.",
        }),
        {
          field: spec(S, "distance", "Distance to the star", "ly", {
            slider: { min: 1, max: 50, step: 0.5 },
            letter: "L₀",
            plain: "Measured on Earth. Light needs one year for a light year.",
          }),
          when: on("ship"),
        },
        {
          field: spec(S, "height", "Height where it forms", "km", {
            slider: { min: 1, max: 20, step: 0.5 },
            letter: "L₀",
            plain: "Measured on the ground.",
          }),
          when: on("muon"),
        },
      ],
    },
    {
      legend: "A probe fired forwards",
      more: true,
      fields: [
        {
          field: spec(S, "probe", "Speed of the probe, on board", "c", {
            slider: { min: -0.99, max: 0.99, step: 0.01 },
            letter: "u′",
            plain: "Fired forwards, as the crew measures it. Below 0 it is fired backwards.",
          }),
          when: on("ship"),
        },
      ],
    },
  ],
  adjust: (v, changed): Partial<FormValues> =>
    changed === "journey" ? { speed: v.journey === "muon" ? "0.995" : "0.8" } : {},
  tryThis: (v) =>
    v.journey === "muon"
      ? [
          "Lower the speed to 0.9. How many muons still arrive?",
          "How long is the way down for the muon itself?",
          "Find the speed at which half of the muons arrive.",
        ]
      : [
          "Try 0.1, 0.5 and 0.9 of the speed of light. When does the clock on board start to matter?",
          "Find the speed at which the crew ages half as much as people on Earth.",
          "Fire the probe at 0.9 from a ship at 0.9. How fast is it for Earth?",
          "How fast must a ship be to reach a star 50 light years away in 10 years on board?",
        ],
  before: "Choose a speed and a distance, then run. Both views of the journey appear here.",
  readings: ({ parameters: { journey }, result: r }) => {
    const [km, time] = journey === "muon" ? ["km", "µs"] : ["ly", "years"];
    return {
      items: [
        { label: "Lorentz factor γ", value: r.gamma },
        { label: "Time outside", value: r.time_outside, unit: time },
        { label: "Time for the traveller", value: r.time_inside, unit: time },
        { label: "Way for the traveller", value: r.distance_inside, unit: km },
      ],
      how: "Exact formulas",
      about: { probe: "Speed of the probe for Earth, in the full results" },
    };
  },
  answer,
  marks: [
    {
      chart: "Space-time diagram",
      phrase: /takes [\d.,]+ (?:years|µs)/,
      trace: "Path of the",
      at: () => 1,
    },
  ],
  charts: ({ lines, parameters: p, result: r }): ChartSpec[] => {
    const muon = p.journey === "muon";
    const unit = muon ? "km" : "light years";
    const top = Math.max(...lines.find((l) => l.id === "start")!.y);
    const own = lines.map((l) =>
      l.id === "traveller" ? { ...l, label: `Path of the ${muon ? "muon" : "ship"}` } : l,
    );
    const charts: ChartSpec[] = [
      {
        tab: "Space-time",
        title: "Space-time diagram",
        data: traces(own, {
          start: { kind: "line", colour: COLOURS.blue },
          end: { kind: "line", colour: COLOURS.green },
          light: { kind: "line", colour: "#ca8a04", dash: "dot" },
          now: { kind: "line", colour: COLOURS.grey, dash: "dash" },
          traveller: { kind: "line", colour: COLOURS.orange },
        }),
        layout: {
          xaxis: {
            title: { text: `Distance x (${unit})` },
            range: [-0.06 * r.distance_outside, 1.3 * r.distance_outside],
          },
          yaxis: { title: { text: `Time × c (${unit})` }, range: [0, top] },
        },
        note: `Time runs upwards. The faster something is, the more its line leans, and tan θ = v ÷ c. Here θ = ${num(r.line_angle)}°. Events on the dashed line happen at the same time for the ${muon ? "muon" : "crew"}.`,
      },
      {
        tab: "Lorentz factor",
        title: "Lorentz factor for each speed",
        data: traces(lines, {
          gammas: { kind: "line", colour: COLOURS.blue },
          here: { kind: "dots", colour: INK },
        }),
        layout: {
          xaxis: { title: { text: "Speed (c)" }, range: [0, 1.02] },
          yaxis: {
            title: { text: "Lorentz factor" },
            range: [0, Math.max(6, 1.15 * r.gamma)],
          },
        },
        note: "Up to a tenth of the speed of light it is 1 to within about half a percent.",
      },
    ];
    if (muon)
      charts.splice(1, 0, {
        tab: "Muons left",
        title: "Muons that are left on the way down",
        data: traces(lines, {
          with: { kind: "line", colour: COLOURS.orange },
          without: { kind: "line", colour: COLOURS.grey, dash: "dash" },
        }),
        layout: {
          xaxis: { title: { text: "Way flown (km)" } },
          yaxis: { title: { text: "Muons left (%)" }, range: [0, 103] },
        },
        note: "Half of all muons at rest decay in 1.52 µs. Counters on mountains and at sea level find far more muons than the grey curve allows.",
      });
    return charts;
  },
  tables: ({ parameters: p, result: r }) => {
    const [way, time] = p.journey === "muon" ? ["km", "µs"] : ["ly", "years"];
    return [
      {
        title: "The journey for both observers",
        columns: ["Outside", "Traveller"],
        rows: [
          [`Length of the way (${way})`, r.distance_outside, r.distance_inside],
          [`Time it takes (${time})`, r.time_outside, r.time_inside],
          [`(cΔt)² − Δx² (${way}²)`, r.interval, r.interval],
          [`The far clock at the start (${time})`, 0, r.clocks_apart],
        ],
      },
      ...(r.probe_outside === null
        ? []
        : [
            {
              title: "Speed of the probe for Earth",
              columns: ["c"],
              rows: [
                ["Simple sum (Galileo)", r.probe_simple],
                ["Relativity", r.probe_outside],
              ] as [string, number][],
            },
          ]),
    ];
  },
};
