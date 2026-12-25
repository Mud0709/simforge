/** IB Foundations P18: refraction and total internal reflection (Physics C.3). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { apart, COLOURS, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.refraction"];
const S = "RefractionRequest";
const degrees = (v: number, sig = 3) => `${num(v, sig)}°`;

function answer({ parameters: p, result: r }: R): string {
  const [n1, n2] = [p.index_1!, p.index_2!];
  if (r.total_reflection) {
    const [critical, angle] = apart(r.critical_angle!, p.angle!, degrees);
    return `None of it gets through. The critical angle is ${critical} and the ray arrives at ${angle}, so all of the light is reflected back at the same angle.`;
  }
  const some = `${num(100 * r.reflected_share, 2)}% of it is reflected.`;
  if (n1 === n2)
    return `The light goes straight on at ${degrees(p.angle!)}. Both sides have the same index, so its speed doesn't change and nothing makes it turn.`;
  const slower = n2 > n1;
  const speeds = apart(r.speed_1, r.speed_2, (v, s) => num(v, s));
  const why = `It ${slower ? "slows down" : "speeds up"} from ${speeds[0]} to ${speeds[1]} × 10⁸ m/s`;
  if (p.angle === 0)
    return `The light goes straight on, because it meets the boundary head-on. ${why}, but every part of a crest does so at the same moment, so it doesn't turn. ${some}`;
  const [from, to] = apart(p.angle!, r.refracted_angle!, degrees);
  const near =
    r.critical_angle !== null
      ? ` From ${degrees(r.critical_angle)} on, nothing would get through.`
      : "";
  return `The light bends ${slower ? "towards" : "away from"} the normal, from ${from} to ${to}. ${why}. ${some}${near}`;
}

export const refraction: KitModule<R> = {
  groups: [
    {
      legend: "The light",
      fields: [
        spec(S, "angle", "Angle of incidence", "°", {
          slider: { min: 0, max: 89, step: 1 },
          letter: "θ₁",
          plain: "Measured from the normal, the line straight out of the boundary.",
        }),
        spec(S, "wavelength", "Wavelength in a vacuum", "nm", {
          slider: { min: 400, max: 700, step: 10 },
          letter: "λ",
          plain: "It sets the colour. 450 is blue, 550 green and 650 red.",
        }),
      ],
    },
    {
      legend: "The two materials",
      fields: [
        spec(S, "index_1", "Index where it comes from", "", {
          slider: { min: 1, max: 2.5, step: 0.01 },
          letter: "n₁",
          plain: "Air is 1, water 1.33, glass about 1.5, diamond 2.42.",
        }),
        spec(S, "index_2", "Index where it goes", "", {
          slider: { min: 1, max: 2.5, step: 0.01 },
          letter: "n₂",
          plain: "In a larger index light is slower.",
        }),
      ],
    },
  ],
  tryThis: [
    "Set the angle to 0. The light still slows down, so why doesn't it bend?",
    "Turn it round: from glass, 1.5, into air, 1. Which way does it bend now?",
    "From glass into air, find the angle where nothing gets through any more.",
    "From water, 1.33, into air: a fish looks up. How much of the sky can it see?",
  ],
  before: "Choose two materials and an angle, then run. The path of the light appears here.",
  readings: ({ result: r }) => ({
    items: [
      {
        label: "Angle of refraction",
        value: r.refracted_angle ?? "none",
        unit: r.refracted_angle === null ? undefined : "°",
      },
      {
        label: "Critical angle",
        value: r.critical_angle ?? "none",
        unit: r.critical_angle === null ? undefined : "°",
      },
      { label: "Speed on the far side", value: r.speed_2, unit: "× 10⁸ m/s" },
      { label: "Wavelength there", value: r.wavelength_2, unit: "nm" },
    ],
    how: "Exact formulas",
    about: { wavelength: "Wavelength there" },
  }),
  answer,
  marks: [
    {
      chart: "How far it bends",
      phrase: /normal, from [\d.]+° to [\d.]+°/,
      trace: "This ray",
      at: () => 0,
    },
  ],
  charts: (r) => [
    {
      tab: "Bending",
      title: "How far it bends",
      data: traces(r.lines, {
        straight: { kind: "line", colour: COLOURS.grey, dash: "dot" },
        critical: { kind: "line", colour: COLOURS.brown, dash: "dash" },
        bent: { kind: "line", colour: COLOURS.blue },
        here: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Angle of incidence (°)" }, range: [0, 90] },
        yaxis: { title: { text: "Angle of refraction (°)" }, range: [0, 92] },
      },
      names: { "Angle of refraction": "refracted ray", "Critical angle": "critical angle" },
    },
    {
      tab: "Reflection",
      title: "How much is reflected",
      data: traces(r.lines, {
        reflected: { kind: "line", colour: COLOURS.orange },
        reflected_here: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Angle of incidence (°)" }, range: [0, 90] },
        yaxis: { title: { text: "Light reflected (%)" }, range: [0, 104] },
      },
      note: "This graph is beyond the IB course. It shows why a window turns into a mirror when you look along it.",
    },
  ],
  tables: ({ parameters: p, result: r }) => [
    {
      title: "The two sides",
      columns: ["Before", "After"],
      rows: [
        ["Refractive index", p.index_1!, p.index_2!],
        ["Angle to the normal (°)", p.angle!, r.refracted_angle ?? "none"],
        ["Speed (10⁸ m/s)", r.speed_1, r.speed_2],
        ["Wavelength (nm)", r.wavelength_1, r.wavelength_2],
        ["Frequency (10¹⁴ Hz)", r.frequency, r.frequency],
      ],
    },
    {
      title: "At the boundary",
      columns: ["Value"],
      rows: [
        ["Critical angle (°)", r.critical_angle ?? "none"],
        ["Light reflected", `${whole(100 * r.reflected_share)}%`],
      ],
    },
  ],
};
