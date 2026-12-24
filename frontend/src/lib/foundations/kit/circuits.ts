/** IB Foundations P8: resistors in circuits (Physics B.5). */
import { spec } from "@/lib/fields";
import { list } from "@/lib/workspace/answers/words";
import { choice, COLOURS, distinct, near, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.circuits"];
const S = "CircuitsRequest";
const amps = (v: number, sig = 3) => `${whole(v, sig)} A`;
const volts = (v: number, sig = 3) => `${whole(v, sig)} V`;

type Resistor = R["result"]["resistors"][number];

/** Who gets the most, with ties said as ties. */
function share(
  all: readonly Resistor[],
  of: (x: Resistor) => number,
  say: (v: number) => string,
  size: string,
): string {
  const most = Math.max(...all.map(of));
  const top = all.filter((x) => near(of(x), most));
  if (top.length === all.length) return `They are equal, so each gets ${say(most)}.`;
  return top.length === 1
    ? `The ${size} one, ${top[0]!.name}, takes the most: ${say(most)}.`
    : `${list(top.map((x) => x.name))} are the ${size} and get ${say(most)} each.`;
}

function answer({ parameters: p, result: r }: R): string {
  const [r1, r2, r3] = r.resistors as [Resistor, Resistor, Resistor];
  const lost =
    p.internal_resistance === 0 ? "" : ` The cell keeps ${volts(r.lost_voltage)} for itself.`;
  if (p.layout === "series") {
    return `In series the resistors all have the same current, ${amps(r.current)}, and share the voltage. ${share(r.resistors, (x) => x.voltage, volts, "largest")}${lost}`;
  }
  if (p.layout === "parallel") {
    return `In parallel the resistors all have the same voltage, ${volts(r.terminal_voltage)}, and share the current. ${share(r.resistors, (x) => x.current, amps, "smallest")}${lost}`;
  }
  const [i1, i2, i3] = distinct([r1.current, r2.current, r3.current], amps) as [
    string,
    string,
    string,
  ];
  return `R₁ takes the whole current, ${i1}. Then it splits: R₂ gets ${i2} and R₃ gets ${i3}${near(r2.current, r3.current) ? "" : ", more through the smaller one"}. R₂ and R₃ share the same voltage, ${volts(r2.voltage)}, and R₁ has ${volts(r1.voltage)}.${lost}`;
}

const bar = (r: R, name: string, pick: (x: R["result"]["resistors"][number]) => number) => ({
  type: "bar" as const,
  name,
  x: r.result.resistors.map((x) => `${x.name} (${whole(x.resistance)} Ω)`),
  y: r.result.resistors.map(pick),
  marker: { color: [COLOURS.blue, COLOURS.orange, COLOURS.green] },
});
const which = (c: { words: RegExpExecArray }) => "₁₂₃".indexOf(c.words[1] ?? "₁");

export const circuits: KitModule<R> = {
  groups: [
    {
      legend: "The circuit",
      fields: [
        choice(
          S,
          "layout",
          "Connection",
          {
            series: "All in series",
            parallel: "All in parallel",
            mixed: "R₁, then R₂ and R₃ in parallel",
          },
          "In series there is one path. In parallel each resistor has its own.",
        ),
        spec(S, "resistance_1", "Resistance R₁", "Ω", {
          slider: { min: 1, max: 50, step: 1 },
          letter: "R₁",
          plain: "How strongly it holds the current back.",
        }),
        spec(S, "resistance_2", "Resistance R₂", "Ω", {
          slider: { min: 1, max: 50, step: 1 },
          letter: "R₂",
          plain: "The second resistor.",
        }),
        spec(S, "resistance_3", "Resistance R₃", "Ω", {
          slider: { min: 1, max: 50, step: 1 },
          letter: "R₃",
          plain: "The third resistor.",
        }),
      ],
    },
    {
      legend: "The cell",
      fields: [
        spec(S, "emf", "Emf ε", "V", {
          slider: { min: 1, max: 24, step: 0.5 },
          letter: "ε",
          plain: "The push of the cell: its full voltage.",
        }),
        spec(S, "internal_resistance", "Internal resistance r", "Ω", {
          slider: { min: 0, max: 10, step: 0.5 },
          letter: "r",
          plain: "The resistance inside the cell itself. 0 is a perfect cell.",
        }),
      ],
    },
  ],
  tryThis: [
    "Connect the same three resistors in parallel. What happens to the current from the cell?",
    "Make R₃ very large, as if it had broken. What happens to R₂?",
    "Set the internal resistance to 0. Which voltages change?",
    "Which resistor gets hottest? Look at the power in the full results.",
  ],
  before: "Choose a connection and run. The currents and voltages appear here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Current from the cell", value: r.current, unit: "A" },
      { label: "Voltage across its terminals", value: r.terminal_voltage, unit: "V" },
      { label: "The three resistors together", value: r.external_resistance, unit: "Ω" },
      { label: "Power from the cell", value: r.cell_power, unit: "W" },
    ],
    how: "From Ohm's law and Kirchhoff's laws",
  }),
  answer,
  marks: [
    {
      chart: "Current",
      phrase: /R(₁) takes the whole current, [\d.,]+ A/,
      trace: "Current",
      at: which,
    },
    { chart: "Current", phrase: /R(₂) gets [\d.,]+ A/, trace: "Current", at: which },
    { chart: "Current", phrase: /R(₃) gets [\d.,]+ A/, trace: "Current", at: which },
    { chart: "Current", phrase: /R(.) takes the most: [\d.,]+ A/, trace: "Current", at: which },
    { chart: "Voltage", phrase: /R(.) takes the most: [\d.,]+ V/, trace: "Voltage", at: which },
    {
      chart: "Current",
      phrase: /R(.) are the smallest and get [\d.,]+ A/,
      trace: "Current",
      at: which,
    },
    {
      chart: "Voltage",
      phrase: /R(.) are the largest and get [\d.,]+ V/,
      trace: "Voltage",
      at: which,
    },
    { chart: "Voltage", phrase: /R(₁) has [\d.,]+ V/, trace: "Voltage", at: which },
  ],
  charts: (r) => {
    const current = {
      tab: "Current",
      title: "Current in each resistor",
      data: [bar(r, "Current", (x) => x.current)],
      layout: { showlegend: false, yaxis: { title: { text: "Current (A)" } } },
    };
    const voltage = {
      tab: "Voltage",
      title: "Voltage across each resistor",
      data: [bar(r, "Voltage", (x) => x.voltage)],
      layout: { showlegend: false, yaxis: { title: { text: "Voltage (V)" } } },
    };
    return [
      // The graph that shows how they differ comes first.
      ...(r.parameters.layout === "series" ? [voltage, current] : [current, voltage]),
      {
        tab: "Cell",
        title: "The cell and the resistors",
        data: traces(r.lines, {
          cell: { kind: "line", colour: COLOURS.blue },
          circuit: { kind: "line", colour: COLOURS.orange },
          now: { kind: "dots", colour: COLOURS.purple },
        }),
        layout: {
          xaxis: { title: { text: "Current from the cell (A)" }, rangemode: "tozero" },
          yaxis: { title: { text: "Voltage across the terminals (V)" }, rangemode: "tozero" },
        },
        names: { "What the cell can give": "Cell", "What the resistors need": "Resistors" },
        note: "The more current the cell gives, the less voltage is left at its terminals. The circuit settles where the two lines cross.",
      },
    ];
  },
  tables: ({ result: r }) => [
    {
      title: "Each resistor",
      columns: ["Resistance (Ω)", "Current (A)", "Voltage (V)", "Power (W)"],
      rows: r.resistors.map((x) => [x.name, x.resistance, x.current, x.voltage, x.power] as const),
    },
    {
      title: "The cell",
      columns: ["Value"],
      rows: [
        ["Current (A)", r.current],
        ["Voltage across the terminals (V)", r.terminal_voltage],
        ["Voltage lost inside (V)", r.lost_voltage],
        ["Power it gives (W)", r.cell_power],
        ["Power wasted inside (W)", r.internal_power],
      ],
    },
  ],
};
