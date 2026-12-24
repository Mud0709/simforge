/** IB Foundations P6: the Doppler effect (Physics C.5). */
import { spec } from "@/lib/fields";
import { percent } from "@/lib/workspace/answers/words";
import { choice, COLOURS, distinct, traces, whole } from "./build";
import type { ChartSpec, FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.doppler"];
const S = "DopplerRequest";
const isSound = (v: FormValues) => v.case !== "light";
const isLight = (v: FormValues) => v.case === "light";

function answer({ parameters: p, result: r }: R): string {
  const closer = p.direction === "towards";
  if (r.frequency_change === 0)
    return "Nothing moves, so the wave you receive is the wave that was sent.";
  if (p.case === "light") {
    const nm = (v: number, sig: number) => `${whole(v, Math.max(sig, 4))} nm`;
    const [sent, received, simple] = distinct(
      [r.sent_wavelength, r.received_wavelength, r.simple_wavelength ?? 0],
      nm,
    ) as [string, string, string];
    return (
      `Motion ${closer ? "squeezes" : "stretches"} the light: you receive ${received} instead of ${sent}, ` +
      `a ${closer ? "blue" : "red"} shift of ${percent(Math.abs(r.wavelength_change))}. ` +
      (received === simple
        ? "The IB formula gives the same to every figure shown."
        : `The IB formula gives ${simple}, which is close only when the speed is far below that of light.`)
    );
  }
  const [heard, sent, other] = distinct(
    [r.received_frequency, r.sent_frequency, r.other_way_frequency],
    (v, sig) => `${whole(v, sig)} Hz`,
  ) as [string, string, string];
  if (p.case === "observer")
    return `Moving ${closer ? "towards" : "away from"} the source, you meet its waves ${closer ? "more" : "less"} often, so you hear ${heard} instead of ${sent}. The waves in the air keep their length. Going the other way you would hear ${other}.`;
  return `Motion ${closer ? "squeezes the waves in front of" : "stretches the waves behind"} the source, so you hear ${heard} instead of ${sent}. ${closer ? "Once it has passed you hear" : "While it was coming you heard"} ${other}.`;
}

export const doppler: KitModule<R> = {
  groups: [
    {
      legend: "What moves",
      fields: [
        choice(
          S,
          "case",
          "Case",
          {
            source: "The source of a sound (HL)",
            observer: "The listener (HL)",
            light: "A star or galaxy sending light",
          },
          "What moves: the source, you, or something that shines.",
        ),
        choice(
          S,
          "direction",
          "Direction",
          { towards: "Closer", away: "Further away" },
          "Towards the other one, or away from it.",
        ),
        {
          field: spec(S, "speed", "Speed", "m/s", {
            slider: { min: 0, max: 300, step: 5 },
            letter: "u",
            plain: "How fast it moves.",
          }),
          when: isSound,
        },
        {
          field: spec(S, "light_speed", "Speed of the star or galaxy", "km/s", {
            slider: { min: 0, max: 60000, step: 500 },
            letter: "v",
            plain: "How fast it moves. Light itself goes at 300,000 km/s.",
          }),
          when: isLight,
        },
      ],
    },
    {
      legend: "The wave sent",
      fields: [
        {
          field: spec(S, "frequency", "Frequency", "Hz", {
            slider: { min: 100, max: 2000, step: 10 },
            letter: "f",
            plain: "How many waves it sends every second. More is a higher note.",
          }),
          when: isSound,
        },
        {
          field: spec(S, "wave_speed", "Speed of sound", "m/s", {
            slider: { min: 200, max: 1500, step: 10 },
            letter: "v",
            plain: "How fast the sound travels: 340 m/s in air.",
          }),
          when: isSound,
        },
        {
          field: spec(S, "wavelength", "Wavelength", "nm", {
            slider: { min: 380, max: 750, step: 1 },
            letter: "λ",
            plain: "The length of one wave, which sets its colour. Red is long, violet is short.",
          }),
          when: isLight,
        },
      ],
    },
  ],
  tryThis: (v) =>
    v.case === "light"
      ? [
          "Let the galaxy move further away. Which way does the line shift, and by how much at 3000 km/s?",
          "Double the speed. Does the shift double?",
          "How fast must it move for the IB formula to be 1 nm wrong?",
        ]
      : [
          "Raise the speed to 170 m/s, half that of sound. What happens to the note?",
          "Let the listener move instead, at the same speed. Is the note the same?",
          "Double the frequency. Does the change in per cent stay the same?",
        ],
  before: "Choose what moves and run. The wave you receive appears here.",
  readings: ({ parameters: p, result: r }) => ({
    items:
      p.case === "light"
        ? [
            { label: "Wavelength received", value: r.received_wavelength, unit: "nm" },
            { label: "Wavelength sent", value: r.sent_wavelength, unit: "nm" },
            { label: "Shift", value: percent(r.wavelength_change, 3) },
            { label: "From the IB formula", value: r.simple_wavelength ?? 0, unit: "nm" },
          ]
        : [
            { label: "Frequency heard", value: r.received_frequency, unit: "Hz" },
            { label: "Frequency sent", value: r.sent_frequency, unit: "Hz" },
            { label: "Change", value: percent(r.frequency_change, 3) },
            { label: "Wavelength in the air", value: r.received_wavelength, unit: "m" },
          ],
    how: "From exact formulas",
  }),
  answer,
  marks: [
    { chart: "Frequency heard", phrase: /hear [\d.,]+ Hz/, trace: "This run", at: () => 0 },
    {
      chart: "Frequency heard",
      phrase: /(?:passed you hear|you heard|would hear) [\d.,]+ Hz/,
      trace: "With the motion",
      at: () => 0,
    },
    { chart: "Wavelength", phrase: /receive [\d.,]+ nm/, trace: "This run", at: () => 0 },
  ],
  charts: (r): ChartSpec[] => [
    r.parameters.case === "light"
      ? {
          tab: "Light",
          title: "Wavelength received at each speed",
          data: traces(r.lines, {
            away: { kind: "line", colour: "#dc2626" },
            towards: { kind: "line", colour: COLOURS.blue },
            simple: { kind: "line", colour: COLOURS.grey, dash: "dash" },
            now: { kind: "dots", colour: COLOURS.purple },
          }),
          layout: {
            xaxis: { title: { text: "Speed of the star or galaxy (km/s)" }, rangemode: "tozero" },
            yaxis: { title: { text: "Wavelength received (nm)" } },
          },
          names: { "Moving away": "Away", "Moving towards you": "Towards you" },
        }
      : {
          tab: "Sound",
          title: "Frequency heard at each speed",
          data: traces(r.lines, {
            towards: { kind: "line", colour: COLOURS.blue },
            away: { kind: "line", colour: COLOURS.orange },
            sent: { kind: "line", colour: COLOURS.grey, dash: "dash" },
            now: { kind: "dots", colour: COLOURS.purple },
            other: { kind: "dots", colour: COLOURS.grey },
          }),
          layout: {
            xaxis: {
              title: {
                text: `Speed of the ${r.parameters.case === "source" ? "source" : "listener"} (m/s)`,
              },
              rangemode: "tozero",
            },
            yaxis: { title: { text: "Frequency heard (Hz)" } },
          },
          names: { "Moving closer": "Closer", "Moving apart": "Apart", "Frequency sent": "Sent" },
        },
  ],
  tables: ({ parameters: p, result: r }) => [
    {
      title: "The wave",
      columns: ["Sent", "Received"],
      rows: [
        ["Frequency (Hz)", r.sent_frequency, r.received_frequency],
        [
          p.case === "light" ? "Wavelength (nm)" : "Wavelength in the air (m)",
          r.sent_wavelength,
          r.received_wavelength,
        ],
      ],
    },
    {
      title: "The change",
      columns: ["Value"],
      rows: [
        ["Frequency", percent(r.frequency_change, 3)],
        ["Wavelength", percent(r.wavelength_change, 3)],
        ["Frequency with the motion reversed (Hz)", r.other_way_frequency],
        ...(r.simple_wavelength === null
          ? []
          : ([
              ["Wavelength from Δλ/λ ≈ v/c (nm)", r.simple_wavelength],
              ["Error of that formula", percent(r.simple_error ?? 0, 2)],
            ] as const)),
      ],
    },
  ],
};
