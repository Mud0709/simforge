/** IB Foundations P6: standing waves on strings and in pipes (Physics C.4). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { count, num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.standing_waves"];
const S = "StandingWavesRequest";

function answer({ parameters: p, result: r }: R): string {
  const [first, second, third] = r.series.map((h) => `${whole(h.frequency)} Hz`);
  const closed = p.medium === "closed_pipe";
  const thing = p.medium === "string" ? "string" : "pipe";
  return (
    `This ${thing} can play ${first}, ${second}, ${third} and ` +
    (closed
      ? "the other odd multiples of the first, but none of the even ones. "
      : "every other whole-number multiple of the first. ") +
    `Harmonic ${p.harmonic} is ${whole(r.frequency)} Hz: its waves are ${num(r.wavelength)} m long, ` +
    `and ${p.medium === "string" ? "the string" : "the air"} stands still at ${count(r.nodes.length, "node")}.`
  );
}

export const standingWaves: KitModule<R> = {
  groups: [
    {
      legend: "The instrument",
      fields: [
        choice(
          S,
          "medium",
          "What vibrates",
          {
            string: "A string",
            open_pipe: "Air in an open pipe",
            closed_pipe: "Air in a pipe closed at one end",
          },
          "A string is fixed at its ends. In a pipe the air vibrates.",
        ),
        spec(S, "length", "Length", "m", {
          slider: { min: 0.1, max: 3, step: 0.05 },
          letter: "L",
          plain: "How long the string or the pipe is.",
        }),
        spec(S, "wave_speed", "Speed of the waves", "m/s", {
          slider: { min: 50, max: 600, step: 1 },
          letter: "v",
          plain: "How fast a wave runs along it. A tighter string is faster.",
        }),
        spec(S, "harmonic", "Harmonic to show", "", {
          slider: { min: 1, max: 8, step: 1 },
          letter: "n",
          plain: "Which note of the series: 1 is the lowest.",
        }),
      ],
    },
  ],
  tryThis: [
    "Halve the length, as a guitarist does by pressing a string. What happens to the notes?",
    "Tighten the string: raise the speed of the waves. Which way do the notes go?",
    "Set the harmonic to 1 and choose an open pipe, then close one end. What happens to the note?",
    "Go up to the next harmonic it can play. How many nodes are added?",
  ],
  // A pipe closed at one end has no even harmonics: go to the odd one below.
  adjust: (v, changed) =>
    changed === "medium" && v.medium === "closed_pipe" && Number(v.harmonic) % 2 === 0
      ? { harmonic: String(Math.max(1, Number(v.harmonic) - 1)) }
      : {},
  before: "Choose an instrument and run. The standing wave appears here.",
  readings: ({ parameters: p, result: r }) => ({
    items: [
      {
        id: "Frequency",
        label: `Frequency of harmonic ${p.harmonic}`,
        value: r.frequency,
        unit: "Hz",
      },
      { label: "Wavelength", value: r.wavelength, unit: "m" },
      { label: "Lowest frequency", value: r.first_harmonic, unit: "Hz" },
      { label: "Nodes", value: r.nodes.length },
    ],
    how: "From v = fλ and the length that has to fit",
  }),
  answer,
  marks: [
    { chart: "How far", phrase: /stands still at \d+ nodes?/, trace: "Nodes", at: () => 0 },
    { chart: "Notes", phrase: /can play [\d.,]*\d Hz/, trace: "Frequency", at: () => 0 },
  ],
  charts: (r) => [
    {
      tab: "Shape",
      title: "How far each point moves",
      data: traces(r.lines, {
        upper: { kind: "line", colour: COLOURS.blue },
        lower: { kind: "line", colour: COLOURS.blue, dash: "dash" },
        nodes: { kind: "dots", colour: INK },
        antinodes: { kind: "dots", colour: COLOURS.orange },
      }),
      layout: {
        xaxis: { title: { text: "Distance from the left end (m)" } },
        yaxis: { title: { text: "Displacement (largest = 1)" } },
      },
      note:
        r.parameters.medium === "string"
          ? undefined
          : "The air moves along the pipe, not across it. The height of the line shows how far.",
    },
    {
      tab: "Notes",
      title: "Notes it can play",
      data: [
        {
          type: "bar",
          name: "Frequency",
          x: r.result.series.map((h) => `Harmonic ${h.harmonic}`),
          y: r.result.series.map((h) => h.frequency),
          marker: {
            color: r.result.series.map((h) =>
              h.harmonic === r.parameters.harmonic ? COLOURS.orange : COLOURS.blue,
            ),
          },
        },
      ],
      layout: { showlegend: false, yaxis: { title: { text: "Frequency (Hz)" } } },
    },
  ],
  tables: ({ result: r }) => [
    {
      title: "The first six harmonics",
      columns: ["Frequency (Hz)", "Wavelength (m)"],
      rows: r.series.map((h) => [`Harmonic ${h.harmonic}`, h.frequency, h.wavelength] as const),
    },
    {
      title: "The wave shown",
      columns: ["Value"],
      rows: [
        ["Period (s)", r.period],
        ["Nodes at (m)", r.nodes.map((x) => num(x)).join(", ")],
        ["Antinodes at (m)", r.antinodes.map((x) => num(x)).join(", ")],
      ],
    },
  ],
};
