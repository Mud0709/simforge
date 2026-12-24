/** IB Foundations P17: a charged particle between two charged plates (Physics D.3). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { choice, COLOURS, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.deflection"];
const S = "DeflectionRequest";
export const PARTICLE = {
  electron: "electron",
  proton: "proton",
  alpha: "alpha particle",
} as const;

const page = (mT: number) => `${whole(Math.abs(mT))} mT ${mT > 0 ? "into" : "out of"} the page`;
/** The strongest magnetic field that the page accepts, in mT. */
const MOST = 1000;

function answer(run: R): string {
  const { parameters: p, result: r } = run;
  const it = `The ${PARTICLE[p.particle!]}`;
  const [volts, mT] = [p.voltage!, p.magnetic!];
  if (volts === 0 && mT === 0)
    return `${it} gets through in a straight line, because there is no field to push it.`;
  const both = Math.max(Math.abs(r.electric_force), Math.abs(r.magnetic_force));
  // 0 where the two forces balance, 1 where one of them acts alone.
  const left = Math.abs(r.electric_force + r.magnetic_force) / both;
  const off = Math.abs(r.deflection) / p.gap!;
  if (r.outcome === "through" && left > 1e-9 && left < 0.01 && off < 0.01)
    return `${it} gets through almost in a straight line, because the electric and the magnetic force almost cancel. They cancel exactly at ${page(r.straight_field)}.`;
  if (r.outcome === "through" && off < 1e-6)
    return left <= 1e-9
      ? `${it} gets through in a straight line, because the electric and the magnetic force cancel. That happens at one speed only, v = E ÷ B. Slower or faster ones are bent.`
      : `${it} gets through almost in a straight line: the force is too weak to bend it much in ${whole(p.length!)} cm.`;
  const up = r.deflection > 0;
  const why =
    mT === 0
      ? `Its charge is ${p.particle === "electron" ? "negative" : "positive"}, so it is pulled towards the ${p.particle === "electron" ? "positive" : "negative"} plate.`
      : volts === 0
        ? "The magnetic force is always at right angles to its motion, so it turns without getting faster."
        : `As it enters, the ${Math.abs(r.electric_force) > Math.abs(r.magnetic_force) ? "electric" : "magnetic"} force is the stronger one.`;
  const fix =
    volts !== 0 && mT === 0 && Math.abs(r.straight_field) <= MOST
      ? ` A magnetic field of ${page(r.straight_field)} would keep it straight.`
      : "";
  if (r.outcome === "through")
    return `${it} gets through, bent ${whole(Math.abs(r.deflection))} cm ${up ? "up" : "down"}. It leaves at ${whole(Math.abs(r.angle!))}° to its first direction. ${why}${fix}`;
  if (r.outcome === "back")
    return `${it} doesn't get through: the ${volts === 0 ? "magnetic field turns" : "fields turn"} it round, and it comes back out ${whole(Math.abs(r.deflection))} cm ${up ? "above" : "below"} the place where it entered. ${why}`;
  return `${it} doesn't get through: it hits the ${r.outcome} plate after ${whole(r.distance)} cm. ${why}${fix}`;
}

export const deflection: KitModule<R> = {
  groups: [
    {
      legend: "The particle",
      fields: [
        choice(
          S,
          "particle",
          "Particle",
          {
            electron: "Electron (−e)",
            proton: "Proton (+e)",
            alpha: "Alpha particle (+2e)",
          },
          "An electron is negative and very light. The other two are positive and heavy.",
        ),
        spec(S, "speed", "Speed as it enters", "million m/s", {
          slider: { min: 0.5, max: 30, step: 0.5 },
          letter: "v",
          plain: "How fast it flies in between the plates.",
        }),
      ],
    },
    {
      legend: "The plates",
      fields: [
        spec(S, "voltage", "Voltage of the top plate", "V", {
          slider: { min: -1000, max: 1000, step: 20 },
          letter: "V",
          plain: "Above 0 the top plate is positive. Below 0 it is negative.",
        }),
        spec(S, "gap", "Distance between the plates", "cm", {
          slider: { min: 0.5, max: 10, step: 0.5 },
          letter: "d",
          plain: "Closer plates make a stronger field.",
        }),
        spec(S, "length", "Length of the plates", "cm", {
          slider: { min: 1, max: 20, step: 0.5 },
          letter: "L",
          plain: "How long the particle is being pushed.",
        }),
      ],
    },
    {
      legend: "Across its path (minus: out of the page)",
      fields: [
        spec(S, "magnetic", "Magnetic field into the page", "mT", {
          slider: { min: -5, max: 5, step: 0.1 },
          letter: "B",
          plain: "It pushes a moving charge at right angles to its motion.",
        }),
      ],
    },
  ],
  tryThis: [
    "Raise the voltage until the electron just hits the plate. Work it out first: how much more bending is needed?",
    "Swap the electron for a proton. Which way does it go, and why so little?",
    "Set the magnetic field to 0.5 mT. Then change only the speed: who is bent up, and who down?",
    "Set the voltage to 0 and the magnetic field to 5 mT. Does the speed at the end change?",
  ],
  before: "Choose a particle and run. Its path between the plates appears here.",
  readings: ({ result: r }) => ({
    items: [
      {
        label: "Height at the end",
        value: Math.abs(r.deflection) < 1e-9 ? 0 : r.deflection,
        unit: "cm",
      },
      { label: "Time between the plates", value: r.time * 1e9, unit: "ns" },
      { label: "Electric field, V ÷ d", value: r.field, unit: "V/m" },
      { label: "Speed at the end", value: r.speed_out, unit: "million m/s" },
    ],
    how: "Exact formulas, for uniform fields",
  }),
  answer,
  marks: [
    {
      chart: "The path",
      phrase: /bent [\d.,×⁰¹²³⁴⁵⁶⁷⁸⁹⁻ ]+ cm/,
      trace: "Where it ends",
      at: () => 0,
    },
    { chart: "The path", phrase: /plate after [\d.,]+ cm/, trace: "Where it ends", at: () => 0 },
    { chart: "The path", phrase: /back out [\d.,]+ cm/, trace: "Where it ends", at: () => 0 },
  ],
  charts: ({ lines }) => [
    {
      tab: "Path",
      title: "The path between the plates",
      data: traces(lines, {
        path: { kind: "line", colour: COLOURS.blue },
        end: { kind: "dots", colour: INK },
        top: { kind: "line", colour: COLOURS.grey },
        bottom: { kind: "line", colour: COLOURS.grey, dash: "dash" },
      }),
      layout: {
        xaxis: { title: { text: "Distance along the plates (cm)" } },
        yaxis: { title: { text: "Height (cm)" } },
      },
      note: "The two axes have their own scales, so an angle on this graph is not the real angle.",
    },
    {
      tab: "Speeds",
      title: "Speed along the plates and upwards",
      data: traces(lines, {
        along: { kind: "line", colour: COLOURS.orange },
        up: { kind: "line", colour: COLOURS.green },
      }),
      layout: {
        xaxis: { title: { text: "Time (ns)" } },
        yaxis: { title: { text: "Speed (million m/s)" } },
      },
    },
  ],
  tables: ({ parameters: p, result: r }) => [
    {
      title: "The flight",
      columns: ["Value"],
      rows: [
        [
          "What happens",
          {
            through: "gets through",
            top: "hits the top plate",
            bottom: "hits the bottom plate",
            back: "comes back out",
          }[r.outcome],
        ],
        ["Height at the end, from the middle (cm)", r.deflection],
        ["Distance along the plates (cm)", r.distance],
        ["Time between the plates (s)", r.time],
        ["Angle as it leaves (°)", r.angle ?? "none"],
        ["Speed at the end (million m/s)", r.speed_out],
      ],
    },
    {
      title: "Fields and forces",
      columns: ["Value"],
      rows: [
        ["Electric field (V/m)", r.field],
        ["Electric force, up is positive (N)", r.electric_force],
        ["Magnetic force as it enters, up is positive (N)", r.magnetic_force],
        [
          "Magnetic field that keeps it straight, into the page (mT)",
          p.voltage === 0 ? "none needed" : r.straight_field,
        ],
        ["Voltage that gives it its first speed from rest (V)", r.gun_voltage],
      ],
    },
  ],
};
