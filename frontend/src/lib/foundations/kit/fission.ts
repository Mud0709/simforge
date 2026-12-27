/** IB Foundations P22: a chain reaction in a reactor (Physics E.4). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, compact, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.fission"];
const S = "FissionRequest";
export const REACTIONS = {
  barium_krypton: "Barium-141, krypton-92 and 3 neutrons",
  xenon_strontium: "Xenon-140, strontium-94 and 2 neutrons",
};

/** The fuel follows from the reactor's heat, which only a steady reaction keeps up. */
const held = (r: R["result"]) => (r.behaviour === "steady" ? "" : ", if it ran steadily");

function answer({ parameters: p, result: r }: R): string {
  const k = r.multiplication;
  const last = r.generations.at(-1)!.fissions;
  const each = `Of the neutrons from one fission, ${Number(num(k)) === 1 && r.behaviour !== "steady" ? num(k, 4) : num(k)} on average ${Number(num(k)) === 1 ? "causes" : "cause"} another`;
  const ends =
    last === 0 ? "nothing is left of it" : `100 fissions have become ${whole(last)} here`;
  // A single reaction can go against the average while its numbers are small.
  const luck =
    r.behaviour !== "steady" && last > 0 && last > 100 !== k > 1
      ? `, by chance: the average is ${whole(100 * k ** 12)}`
      : "";
  const wants =
    r.steady_rods === null
      ? p.moderator === "none"
        ? " Fast neutrons rarely split uranium-235, so it needs a moderator."
        : " Even without control rods too few neutrons would be left."
      : ` Rods that absorb ${num(r.steady_rods)}% would keep it steady.`;
  if (r.behaviour === "steady")
    return `${each}, so the chain reaction is ${Math.abs(k - 1) < 0.0005 ? "" : "almost "}steady: that is how a reactor runs. After 12 generations ${ends}, and chance decides the difference.`;
  return `${each}, so the chain reaction ${r.behaviour}. After 12 generations ${ends}${luck}.${wants}`;
}

export const fission: KitModule<R> = {
  groups: [
    {
      legend: "What you control",
      fields: [
        spec(S, "rods", "Neutrons absorbed by control rods", "%", {
          slider: { min: 0, max: 100, step: 0.5 },
          letter: "r",
          plain: "Push the rods in to absorb more, pull them out to absorb fewer.",
        }),
        choice(
          S,
          "moderator",
          "Moderator",
          { water: "Water slows the neutrons", none: "None: the neutrons stay fast" },
          "Neutrons lose speed when they bump into light nuclei. Slow ones split uranium-235 best.",
        ),
      ],
    },
    {
      legend: "The core",
      fields: [
        spec(S, "released", "Neutrons from each fission", "", {
          slider: { min: 2, max: 3, step: 0.1 },
          letter: "N",
          plain: "2 or 3 each time. The average for uranium-235 is about 2.5.",
        }),
        spec(S, "escaped", "Neutrons that escape", "%", {
          slider: { min: 0, max: 80, step: 1 },
          plain: "In a small core more of them reach the edge and are lost.",
        }),
        spec(S, "captured", "Captured without a split", "%", {
          slider: { min: 0, max: 80, step: 1 },
          plain: "Uranium-238 and the products of fission swallow some of those left.",
        }),
      ],
    },
    {
      legend: "Energy and fuel",
      more: true,
      fields: [
        choice(S, "reaction", "Uranium-235 splits into", REACTIONS, "Two common ways to split."),
        spec(S, "power", "Heat of the reactor", "MW", {
          slider: { min: 100, max: 5000, step: 100 },
          letter: "P",
          plain: "A large power station makes about 3000 MW of heat and 1000 MW of electricity.",
        }),
      ],
    },
    {
      legend: "Luck",
      more: true,
      fields: [
        spec(S, "seed", "Luck: another number, other results", "", {
          plain: "The same number always gives the same reaction.",
        }),
      ],
    },
  ],
  tryThis: [
    "Find the rods' setting at which the reaction neither grows nor dies out.",
    "Pull the rods out completely. How many fissions are there after 12 generations?",
    "Take the moderator away. Why does the reaction stop although the neutrons are faster?",
    "Make the core smaller: let 60% escape. Can it still run?",
  ],
  before: "Set the control rods, then run. The chain reaction appears here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Neutrons that cause another fission", value: r.multiplication },
      {
        label: "Rods needed to keep it steady",
        value: r.steady_rods ?? "none",
        unit: r.steady_rods === null ? undefined : "%",
      },
      { label: "Energy of one fission", value: r.energy, unit: "MeV" },
      {
        id: "Fuel",
        label: `Uranium-235 used in a day${held(r)}`,
        value: r.fuel_per_day,
        unit: "kg",
      },
    ],
    how: "Exact formulas; one reaction drawn at random",
    about: { seed: "The reaction drawn, on the graph" },
  }),
  answer,
  marks: [
    {
      chart: "Fissions in each generation",
      phrase: /100 fissions have become [\d,]+ here|nothing is left of it/,
      trace: "This reaction",
      at: () => 12,
    },
  ],
  charts: ({ lines, result: r }) => {
    const top = Math.max(1.6, lines.find((l) => l.id === "by_rods")!.y[0]! * 1.08);
    return [
      {
        tab: "Generations",
        title: "Fissions in each generation",
        data: traces(lines, {
          average: { kind: "line", colour: COLOURS.grey, dash: "dash" },
          fissions: { kind: "line", colour: COLOURS.orange },
        }),
        layout: {
          xaxis: { title: { text: "Generation" }, dtick: 2 },
          yaxis: { title: { text: "Fissions" }, rangemode: "tozero" },
        },
        note: "One reaction with its luck, and the average of many. Another luck number gives another one.",
      },
      {
        tab: "Control rods",
        title: "Neutrons that go on, for each rod setting",
        data: traces(lines, {
          by_rods: { kind: "line", colour: COLOURS.blue },
          one: { kind: "line", colour: COLOURS.green, dash: "dash" },
          here: { kind: "dots", colour: INK },
        }),
        layout: {
          xaxis: { title: { text: "Neutrons absorbed by the rods (%)" }, range: [0, 101] },
          yaxis: { title: { text: "Fissions caused by one fission" }, range: [0, top] },
        },
        names: { Steady: "steady" },
        note:
          r.steady_rods === null
            ? "The line never reaches 1: this core can't run."
            : "Above the dashed line the reaction grows, below it dies out.",
      },
    ];
  },
  tables: ({ parameters: p, result: r }) => [
    {
      title: "Energy",
      columns: ["Value"],
      rows: [
        ["Reaction", REACTIONS[p.reaction!]],
        ["Mass lost in one fission (u)", r.mass_lost],
        ["Energy of one fission (MeV)", r.energy],
        ["The same (10⁻¹¹ J)", r.energy_joules],
        ["Energy of 1 kg of uranium-235", `${compact(r.energy_per_kilogram * 1e13)} J`],
        [`Fissions a second${held(r)}`, compact(r.fissions_per_second * 1e19)],
        [`Uranium-235 used in a day${held(r)} (kg)`, r.fuel_per_day],
      ],
    },
    {
      title: "Where the neutrons went",
      columns: ["Fissions", "Neutrons", "Escaped", "Rods", "Captured"],
      rows: r.generations.map((g, i) => [
        `Generation ${i}`,
        g.fissions,
        g.neutrons,
        g.escaped,
        g.absorbed,
        g.captured,
      ]),
    },
  ],
};
