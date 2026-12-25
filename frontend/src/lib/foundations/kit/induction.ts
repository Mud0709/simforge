/** IB Foundations P27: Faraday's and Lenz's laws (Physics D.4, HL). */
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, traces } from "./build";
import type { ChartSpec, FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.induction"];
const S = "InductionRequest";
const volts = (v: number) => `${num(Math.abs(v))} V`;
const amps = (v: number) => `${num(Math.abs(v))} A`;

function answer({ parameters: p, result: r }: R): string {
  if (r.emf === 0) {
    const why =
      p.setup === "change"
        ? "The field doesn't change, so the flux doesn't either"
        : p.field === 0
          ? "There is no field, so there is no flux that could change"
          : "The rod stands still, so the flux doesn't change";
    return `There is no voltage here. ${why}.`;
  }
  if (p.setup === "rod")
    return `The moving rod makes a voltage of ${volts(r.emf)}. It drives ${amps(r.current)} ${r.emf > 0 ? "clockwise" : "anticlockwise"} round the circuit. The field pulls on that current with ${num(Math.abs(r.force!))} N, against the motion, so somebody has to keep pulling. That work becomes electrical energy.`;
  if (p.setup === "coil")
    return `The turning coil makes a voltage that swings between ${volts(r.emf)} and −${volts(r.emf)}. It is largest when no flux passes through the coil, because just then the flux changes fastest.`;
  const falls = Math.abs(p.end_field!) < p.field! && p.end_field! >= 0;
  return `While the field goes from ${num(p.field!)} T to ${num(p.end_field!)} T, the coil makes ${volts(r.emf)}. The current of ${amps(r.current)} works against the change: its own field ${falls ? "tries to replace what disappears" : "points against what is being added"}.`;
}

const on =
  (...setups: string[]) =>
  (v: FormValues) =>
    setups.includes(v.setup!);

export const induction: KitModule<R> = {
  groups: [
    {
      legend: "What changes the flux",
      fields: [
        choice(
          S,
          "setup",
          "Experiment",
          {
            rod: "A rod slides along rails",
            coil: "A coil turns, like in a generator",
            change: "The field through a coil changes",
          },
          "The area, the angle or the field: any of them changes the flux.",
        ),
        {
          field: spec(S, "speed", "Speed of the rod", "m/s", {
            slider: { min: -10, max: 10, step: 0.5 },
            letter: "v",
            plain: "Below 0 it moves to the left.",
          }),
          when: on("rod"),
        },
        {
          field: spec(S, "length", "Length of the rod", "m", {
            slider: { min: 0.1, max: 1, step: 0.05 },
            letter: "L",
            plain: "Between the two rails.",
          }),
          when: on("rod"),
        },
        {
          field: spec(S, "frequency", "Turns each second", "Hz", {
            slider: { min: 0.5, max: 50, step: 0.5 },
            letter: "f",
            plain: "Mains electricity has 50 or 60.",
          }),
          when: on("coil"),
        },
        {
          field: spec(S, "end_field", "Field at the end", "T", {
            slider: { min: -1, max: 1, step: 0.05 },
            letter: "B₂",
            plain: "0 means the magnet is switched off. Below 0 it points the other way.",
          }),
          when: on("change"),
        },
        {
          field: spec(S, "change_time", "How long the change takes", "s", {
            slider: { min: 0.01, max: 1, step: 0.01 },
            letter: "Δt",
            plain: "The faster it goes, the higher the voltage.",
          }),
          when: on("change"),
        },
      ],
    },
    {
      legend: "The field and the circuit",
      fields: [
        spec(S, "field", "Magnetic field", "T", {
          slider: { min: 0, max: 2, step: 0.05 },
          letter: "B",
          plain: "A fridge magnet has 0.01 T, a hospital scanner 1.5 T.",
        }),
        {
          field: spec(S, "turns", "Turns of the coil", "", {
            slider: { min: 1, max: 500, step: 1 },
            letter: "N",
            plain: "Each turn adds its own voltage.",
          }),
          when: on("coil", "change"),
        },
        {
          field: spec(S, "area", "Area of the coil", "cm²", {
            slider: { min: 10, max: 500, step: 10 },
            letter: "A",
            plain: "What one turn encloses. 1 cm² is 0.0001 m².",
          }),
          when: on("coil", "change"),
        },
        spec(S, "resistance", "Resistance of the circuit", "Ω", {
          slider: { min: 0.5, max: 50, step: 0.5 },
          letter: "R",
          plain: "It sets the current, not the voltage.",
        }),
      ],
    },
  ],
  tryThis: (v) =>
    v.setup === "coil"
      ? [
          "Double the turns each second. What happens to the graph, in both directions?",
          "Where is the coil when the voltage is 0?",
          "Find three ways to double the largest voltage.",
        ]
      : v.setup === "change"
        ? [
            "Make the change ten times as fast. What happens to the voltage?",
            "Let the field grow from 0.5 T to 1 T. What does the current do now?",
            "Turn the field round, from 0.5 T to −0.5 T.",
          ]
        : [
            "Move the rod to the left. Which way does the current flow now?",
            "Double the speed. What happens to the voltage, the force and the power?",
            "Raise the resistance. Why does the rod get easier to pull?",
            "Set the speed to 0. Is there still flux?",
          ],
  before: "Choose an experiment, then run. The circuit and its current appear here.",
  readings: ({ parameters: p, result: r }) => ({
    items: [
      {
        label: p.setup === "coil" ? "Largest voltage" : "Voltage (emf)",
        value: Math.abs(r.emf),
        unit: "V",
      },
      {
        label: p.setup === "coil" ? "Largest current" : "Current",
        value: Math.abs(r.current),
        unit: "A",
      },
      { label: "Largest flux linkage", value: r.linkage, unit: "Wb" },
      p.setup === "rod"
        ? { label: "Force on the rod", value: Math.abs(r.force!), unit: "N" }
        : { label: p.setup === "coil" ? "Average power" : "Power", value: r.power, unit: "W" },
    ],
    how: "Exact formulas",
  }),
  answer,
  marks: [
    {
      chart: "Voltage over time",
      phrase: /voltage of [\d.,]+ V|makes [\d.,]+ V/,
      trace: "emf",
      at: (line) => (line.x.length - 1) / 2,
    },
    {
      chart: "Voltage over time",
      phrase: /between [\d.,]+ V/,
      trace: "emf",
      at: (line) => (line.x.length - 1) / 8,
    },
  ],
  charts: ({ lines, parameters: p }): ChartSpec[] => {
    const xaxis = { title: { text: "Time (s)" } };
    return [
      {
        tab: "Voltage",
        title: "Voltage over time",
        data: traces(lines, {
          faster: { kind: "line", colour: COLOURS.grey, dash: "dot" },
          emf: { kind: "line", colour: COLOURS.orange },
        }),
        layout: { xaxis, yaxis: { title: { text: "emf (V)" }, rangemode: "tozero" } },
        note:
          p.setup === "coil"
            ? "Turning twice as fast makes the peaks twice as high and twice as many."
            : p.setup === "rod"
              ? "Above 0 the current runs clockwise round the circuit, below 0 anticlockwise."
              : "Above 0 the current runs clockwise, so its own field points into the page. Below 0 it points out.",
      },
      {
        tab: "Flux",
        title: "Flux linkage over time",
        data: traces(lines, { linkage: { kind: "line", colour: COLOURS.blue } }),
        layout: { xaxis, yaxis: { title: { text: "Flux linkage (Wb)" }, rangemode: "tozero" } },
        note: "The voltage is how steeply this falls. Where it is flat, there is none.",
      },
    ];
  },
  tables: ({ result: r }) => [
    {
      title: "The circuit",
      columns: ["Value"],
      rows: [
        ["Largest flux through one turn (Wb)", r.flux],
        ["Largest flux linkage (Wb)", r.linkage],
        ["emf (V)", r.emf],
        ["Current (A)", r.current],
        ...(r.force === null
          ? []
          : ([["Force on the rod, to the right (N)", r.force]] as [string, number][])),
        ["Power (W)", r.power],
        ["Time shown (s)", r.duration],
        ["Energy turned into heat in that time (J)", r.energy],
      ],
    },
  ],
};
