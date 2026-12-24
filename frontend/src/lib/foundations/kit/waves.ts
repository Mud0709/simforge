/** IB Foundations P6: a travelling wave (Physics C.2). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, traces, wavelengths, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.waves"];
const S = "WavesRequest";

function answer({ parameters: p, result: r }: R): string {
  const start =
    "The wave moves on, but the medium only swings on the spot. " +
    `One wavelength, ${whole(r.wavelength)} m, goes past every ${whole(r.period)} s. `;
  if (p.place === 0)
    return `${start}You are watching the source itself: every other point copies it later.`;
  const off = r.phase_difference;
  const how =
    off < 0.5
      ? "so the two move together at every moment"
      : off > 179.5
        ? "so the two move opposite ways at every moment"
        : `which leaves the two ${num(off)}° out of step`;
  return `${start}The point ${whole(p.place!)} m from the source is ${wavelengths(r.waves_between)} away, ${how}.`;
}

export const waves: KitModule<R> = {
  groups: [
    {
      legend: "The wave",
      fields: [
        choice(
          S,
          "kind",
          "Type of wave",
          {
            transverse: "Transverse: swings across",
            longitudinal: "Longitudinal: swings along",
          },
          "Which way each bit of the medium swings: across the wave’s path, or along it.",
        ),
        spec(S, "frequency", "Frequency", "Hz", {
          slider: { min: 0.5, max: 5, step: 0.1 },
          letter: "f",
          plain: "How many waves pass a point each second.",
        }),
        spec(S, "wave_speed", "Speed of the wave", "m/s", {
          slider: { min: 0.2, max: 4, step: 0.1 },
          letter: "v",
          plain: "How fast the pattern travels.",
        }),
        spec(S, "amplitude", "Amplitude", "cm", {
          slider: { min: 1, max: 10, step: 0.5 },
          letter: "A",
          plain: "How far each bit swings from its resting place.",
        }),
      ],
    },
    {
      legend: "The point you watch",
      fields: [
        spec(S, "place", "Distance from the source", "m", {
          slider: { min: 0, max: 2, step: 0.05 },
          letter: "x",
          plain: "The spot in the medium you keep an eye on.",
        }),
      ],
    },
  ],
  tryThis: [
    "Double the frequency. What happens to the wavelength?",
    "Watch a point exactly one wavelength from the source. How does it move?",
    "Double the amplitude. Does the wave arrive any sooner?",
    "Change to a longitudinal wave. Which numbers change?",
  ],
  before: "Set up a wave and run. The wave and the point you watch appear here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Wavelength", value: r.wavelength, unit: "m" },
      { label: "Period", value: r.period, unit: "s" },
      { label: "Phase difference from the source", value: r.phase_difference, unit: "°" },
      { label: "Top speed of the medium", value: r.top_speed, unit: "m/s" },
    ],
    how: "From v = fλ and the equation of a sine wave",
    about: { amplitude: "Top speed of the medium", place: "Phase difference from the source" },
  }),
  answer,
  marks: [
    {
      chart: "The wave at one moment",
      phrase: /The point [\d.,]+ m from the source/,
      trace: "The point you watch",
      at: () => 0,
    },
  ],
  charts: (r) => [
    {
      tab: "Along the wave",
      title: "The wave at one moment",
      data: traces(r.lines, {
        now: { kind: "line", colour: COLOURS.blue },
        later: { kind: "line", colour: COLOURS.blue, dash: "dot" },
        place: { kind: "dots", colour: COLOURS.orange },
      }),
      layout: {
        xaxis: { title: { text: "Distance from the source (m)" } },
        yaxis: { title: { text: "Displacement (cm)" } },
      },
      note:
        r.parameters.kind === "longitudinal"
          ? "How far each slice has moved along the wave, not what it looks like. The distance between two tops is still the wavelength."
          : "This is a photo of the wave, so the distance between two tops is the wavelength.",
    },
    {
      tab: "At one point",
      title: "Two points as time passes",
      data: traces(r.lines, {
        source_time: { kind: "line", colour: INK, dash: "dash" },
        place_time: { kind: "line", colour: COLOURS.orange },
      }),
      layout: {
        xaxis: { title: { text: "Time (s)" } },
        yaxis: { title: { text: "Displacement (cm)" } },
      },
      note: "This follows single points through time, so the distance between two tops is the period.",
    },
  ],
  tables: ({ result: r }) => [
    {
      title: "The wave",
      columns: ["Value"],
      rows: [
        ["Wavelength (m)", r.wavelength],
        ["Period (s)", r.period],
        ["Time to reach the point (s)", r.delay],
        ["Wavelengths between source and point", r.waves_between],
        ["Phase difference (°)", r.phase_difference],
        ["Top speed of the medium (m/s)", r.top_speed],
      ],
    },
  ],
};
