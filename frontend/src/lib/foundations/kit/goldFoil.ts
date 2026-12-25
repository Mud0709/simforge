/** IB Foundations P21: alpha particles, a gold nucleus and its size (Physics E.1). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { apart, COLOURS, traces } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.gold_foil"];
const S = "GoldFoilRequest";

function answer({ parameters: p, result: r }: R): string {
  if (r.touches)
    return `The alpha particle gets through to the nucleus: ${num(r.closest)} fm between their centres is less than their two radii, ${num(r.touching)} fm. There the strong nuclear force acts too, so the path drawn here is no longer right.`;
  if (p.offset === 0)
    return `The alpha particle flies straight at the nucleus, stops ${num(r.closest)} fm from its centre and comes straight back. There all of its kinetic energy has become electric potential energy.`;
  const [close, size] = apart(r.closest, r.nuclear_radius);
  const how =
    r.angle > 90
      ? `is turned back, by ${num(r.angle)}°`
      : r.angle < 5
        ? `flies almost straight on: it turns by only ${num(r.angle, 2)}°`
        : `is turned aside by ${num(r.angle)}°`;
  return `The alpha particle ${how}. At its closest it is ${close} fm from the centre of the nucleus, which has a radius of ${size} fm. Both are positive, so they push each other away.`;
}

export const goldFoil: KitModule<R> = {
  groups: [
    {
      legend: "The alpha particle",
      fields: [
        spec(S, "offset", "Aimed beside the centre", "fm", {
          slider: { min: 0, max: 200, step: 1 },
          letter: "b",
          plain:
            "1 fm is 10⁻¹⁵ m. A whole gold atom is 270,000 fm across, so most miss by far more.",
        }),
        spec(S, "energy", "Kinetic energy", "MeV", {
          slider: { min: 1, max: 30, step: 0.5 },
          letter: "Eₖ",
          plain: "Rutherford's team used about 5 to 8 MeV, from a radioactive source.",
        }),
      ],
    },
    {
      legend: "The nucleus",
      fields: [
        spec(S, "protons", "Protons", "", {
          slider: { min: 1, max: 100, step: 1 },
          letter: "Z",
          plain: "They repel the alpha particle. Gold has 79, silver 47.",
        }),
        spec(S, "nucleons", "Protons and neutrons", "", {
          slider: { min: 1, max: 260, step: 1 },
          letter: "A",
          plain: "They set the size of the nucleus. Gold has 197, silver 107.",
        }),
      ],
    },
  ],
  tryThis: [
    "Aim straight at the centre: set the offset to 0. Where does it stop?",
    "Aim 1000 fm beside it. Why did most alpha particles fly almost straight on?",
    "Aim at the centre and raise the energy until the particle touches the nucleus.",
    "Which offset turns the particle by exactly 90°?",
  ],
  before: "Aim an alpha particle at a nucleus, then run. Its path appears here.",
  adjust: (v, changed) => {
    const [z, a] = [Number(v.protons), Number(v.nucleons)];
    if (!(z > a)) return {};
    return changed === "protons"
      ? { nucleons: String(Math.min(300, Math.round(2.5 * z))) }
      : { protons: String(Math.max(1, Math.round(0.4 * a))) };
  },
  readings: ({ result: r }) => ({
    items: [
      { label: "Angle it is turned by", value: r.angle, unit: "°" },
      { label: "Closest distance", value: r.closest, unit: "fm" },
      { label: "Closest if aimed at the centre", value: r.head_on, unit: "fm" },
      { label: "Radius of the nucleus", value: r.nuclear_radius, unit: "fm" },
    ],
    how: "Exact formulas",
    about: { nucleons: "Radius of the nucleus" },
  }),
  answer,
  marks: [
    {
      chart: "Angle for each aim",
      phrase: /by (?:only )?[\d.]+°|comes straight back/,
      trace: "This run",
      at: () => 0,
    },
  ],
  charts: ({ lines }) => [
    {
      tab: "Angle",
      title: "Angle for each aim",
      data: traces(lines, {
        angles: { kind: "line", colour: COLOURS.blue },
        here: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Aimed beside the centre (fm)" }, rangemode: "tozero" },
        yaxis: { title: { text: "Angle it is turned by (°)" }, range: [0, 188], dtick: 45 },
      },
      note: "Beyond the IB course as a formula. The shape matters: only a near hit turns a particle back.",
    },
    {
      tab: "Nucleus (HL)",
      title: "Radius of every nucleus",
      data: traces(lines, {
        radii: { kind: "line", colour: COLOURS.green },
        nucleus: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Nucleon number A" }, range: [0, 305] },
        yaxis: { title: { text: "Radius (fm)" }, rangemode: "tozero" },
      },
      note: "Eight times the nucleons only doubles the radius. So the volume grows with A, and every nucleus has the same density.",
    },
  ],
  tables: ({ parameters: p, result: r }) => [
    {
      title: "The flight",
      columns: ["Value"],
      rows: [
        ["Angle (°)", r.angle],
        ["Closest distance (fm)", r.closest],
        ["Closest distance head-on (fm)", r.head_on],
        ["Speed far away (10⁷ m/s)", r.speed],
        ["Speed at the closest point (10⁷ m/s)", r.slowest],
        ["Offset that turns it by 90° (fm)", r.right_angle_offset],
      ],
    },
    {
      title: "The nucleus",
      columns: ["Value"],
      rows: [
        ["Protons Z", p.protons!],
        ["Neutrons", r.neutrons],
        ["Radius (fm)", r.nuclear_radius],
        ["Density (10¹⁷ kg/m³)", r.density],
        ["Both radii together (fm)", r.touching],
        ["Energy to touch it head-on (MeV)", r.energy_to_touch],
      ],
    },
  ],
};
