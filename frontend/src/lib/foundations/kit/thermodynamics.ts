/** IB Foundations P26: heat, work, entropy and the Carnot engine (Physics B.4, HL). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, traces } from "./build";
import type { ChartSpec, FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.thermodynamics"];
const S = "ThermodynamicsRequest";
const kelvin = (t: number) => `${num(t, t >= 1000 ? 4 : 3)} K`;
const joules = (v: number) => `${num(Math.abs(v))} J`;

function answer({ parameters: p, result: r }: R): string {
  const [from, to] = [kelvin(p.temperature!), kelvin(r.states.at(-1)!.temperature)];
  const grows = p.expansion! > 1;
  if (p.process === "carnot")
    return `${num(100 * r.efficiency!)}% of the heat becomes work: ${joules(r.work)} of ${joules(r.heat_in)}. The rest has to go to the cold reservoir at ${kelvin(p.cold!)}, or the gas couldn't get back to its start. No engine between these two temperatures does better.`;
  if (p.process === "free")
    return `None of it: there is no heat and no work, because the gas rushes into empty space. So it stays at ${from}. Still its entropy grows by ${num(r.entropy)} J/K, and that is why it never goes back by itself.`;
  if (p.process === "isovolumetric") {
    if (r.heat === 0) return `Nothing happens: the gas is already at ${from}.`;
    return r.heat > 0
      ? `None of the ${joules(r.heat)} of heat becomes work, because the piston doesn't move. All of it warms the gas from ${from} to ${to}.`
      : `The gas gives away ${joules(r.heat)} of heat and cools from ${from} to ${to}. The piston doesn't move, so no work is done.`;
  }
  if (p.expansion === 1)
    return `Nothing happens: the volume stays the same, and so does everything else.`;
  if (p.process === "isobaric")
    return grows
      ? `${num(100 * r.efficiency!)}% of the heat becomes work: ${joules(r.work)} of ${joules(r.heat)}. The other ${joules(r.energy)} warm the gas from ${from} to ${to}, because it has to get hotter to expand at the same pressure.`
      : `The gas is squeezed with ${joules(r.work)} of work and gives away ${joules(r.heat)} of heat. That is more, so its internal energy falls and it cools from ${from} to ${to}.`;
  if (p.process === "isothermal")
    return grows
      ? `All ${joules(r.heat)} of heat become work, because the gas stays at ${from} and keeps its internal energy. But this works only once: to do it again, the gas must first be squeezed back.`
      : `The ${joules(r.work)} of work that squeeze the gas all leave it as heat. So its internal energy doesn't change, and it stays at ${from}.`;
  return grows
    ? `No heat gets in, so the gas pays for its ${joules(r.work)} of work with its own internal energy. It cools from ${from} to ${to}.`
    : `No heat gets out, so the ${joules(r.work)} of work that squeeze the gas stay in it. It heats up from ${from} to ${to}.`;
}

const when =
  (...kinds: string[]) =>
  (v: FormValues) =>
    kinds.includes(v.process!);

export const thermodynamics: KitModule<R> = {
  groups: [
    {
      legend: "What the gas goes through",
      fields: [
        choice(
          S,
          "process",
          "Change",
          {
            isobaric: "Constant pressure (isobaric)",
            isovolumetric: "Constant volume (isovolumetric)",
            isothermal: "Constant temperature (isothermal)",
            adiabatic: "No heat in or out (adiabatic)",
            free: "Into empty space (irreversible)",
            carnot: "Carnot engine, one cycle",
          },
          "One change, or a whole engine that brings the gas back to its start.",
        ),
        {
          field: spec(S, "expansion", "Volume grows to", "× the start", {
            slider: { min: 0.2, max: 5, step: 0.1 },
            letter: "V₂",
            plain: "Below 1 the gas is squeezed instead.",
          }),
          when: when("isobaric", "isothermal", "adiabatic", "free", "carnot"),
        },
        {
          field: spec(S, "end_temperature", "Temperature at the end", "K", {
            slider: { min: 50, max: 1200, step: 10 },
            letter: "T₂",
            plain: "0 K is −273 °C.",
          }),
          when: when("isovolumetric"),
        },
      ],
    },
    {
      legend: "The gas at the start",
      fields: [
        spec(S, "temperature", "Temperature", "K", {
          slider: { min: 100, max: 1200, step: 10 },
          letter: "T₁",
          plain: "In a Carnot engine it is the hot reservoir's.",
        }),
        {
          field: spec(S, "cold", "Cold reservoir", "K", {
            slider: { min: 50, max: 1000, step: 10 },
            letter: "T꜀",
            plain: "Where the engine leaves the heat it can't use, often a river or the air.",
          }),
          when: when("carnot"),
        },
        spec(S, "pressure", "Pressure", "kPa", {
          slider: { min: 10, max: 1000, step: 10 },
          letter: "P₁",
          plain: "The air around us has about 100 kPa.",
        }),
        spec(S, "volume", "Volume", "litres", {
          slider: { min: 1, max: 50, step: 1 },
          letter: "V₁",
          plain: "1 litre is 0.001 m³, and 1 kPa × 1 litre is 1 J.",
        }),
      ],
    },
  ],
  adjust: (v, changed): Partial<FormValues> => {
    if (changed !== "process") return {};
    const wider = Number(v.expansion) > 1 ? {} : { expansion: "2" };
    if (v.process === "free") return wider;
    if (v.process !== "carnot") return {};
    const hot = Number(v.temperature);
    return { ...wider, ...(hot > Number(v.cold) ? {} : { temperature: "600", cold: "300" }) };
  },
  tryThis: (v) =>
    v.process === "carnot"
      ? [
          "Lower the cold reservoir to 150 K. What happens to the efficiency?",
          "Make the two temperatures almost equal. How much work is left?",
          "Expand further in the first step. Does the efficiency change?",
          "A car engine reaches 2500 K and the air has 300 K. What is the limit?",
        ]
      : [
          "Give the gas heat at constant volume. How much of it becomes work?",
          "Compare constant temperature with no heat at all. Which does more work?",
          "Squeeze the gas to 0.2 without letting heat out. How hot does it get?",
          "Let it expand into empty space. What changes, and what doesn't?",
        ],
  before: "Choose a change and the gas, then run. The piston moves here.",
  readings: ({ parameters: p, result: r }) => ({
    items: [
      // One cycle takes heat in and gives some of it away again: its net heat is just the work.
      p.process === "carnot"
        ? { label: "Heat taken in each cycle", value: r.heat_in, unit: "J" }
        : { label: "Heat given to the gas", value: r.heat, unit: "J" },
      { label: "Work done by the gas", value: r.work, unit: "J" },
      { label: "Change of internal energy", value: r.energy, unit: "J" },
      { label: "Change of its entropy", value: r.entropy, unit: "J/K" },
    ],
    how: "Exact formulas",
  }),
  answer,
  marks: [
    {
      chart: "Pressure and volume",
      phrase: /from [\d.,]+ K to [\d.,]+ K/,
      trace: "The gas",
      at: (line) => line.x.length - 1,
    },
    {
      chart: "Pressure and volume",
      phrase: /stays at [\d.,]+ K/,
      trace: "The gas",
      at: (line) => line.x.length - 1,
    },
    {
      chart: "Pressure and volume",
      phrase: /cold reservoir at [\d.,]+ K/,
      trace: "The gas",
      at: (line) => (5 / 8) * (line.x.length - 1),
    },
  ],
  charts: ({ lines, parameters: p, result: r }): ChartSpec[] => {
    const path = lines.find((l) => l.id === "path")!;
    const floor = { x: [path.x.at(-1)!, path.x[0]!], y: [0, 0] };
    const area = {
      id: "area",
      label: "Work",
      x: p.process === "carnot" ? path.x : [...path.x, ...floor.x],
      y: p.process === "carnot" ? path.y : [...path.y, ...floor.y],
    };
    const free = p.process === "free";
    const bars = [
      [p.process === "carnot" ? "Net heat Q" : "Heat Q", r.heat, COLOURS.orange],
      ["Internal energy ΔU", r.energy, COLOURS.purple],
      ["Work W", r.work, COLOURS.green],
    ] as const;
    const both = [
      {
        tab: "P-V diagram",
        title: "Pressure and volume",
        data: traces([...(free || r.work === 0 ? [] : [area]), ...lines], {
          area: { kind: "area", colour: COLOURS.money },
          isotherm_start: { kind: "line", colour: COLOURS.grey, dash: "dot" },
          isotherm_end: { kind: "line", colour: COLOURS.blue, dash: "dot" },
          path: { kind: free ? "dots" : "line", colour: free ? INK : COLOURS.orange },
        }),
        layout: {
          xaxis: { title: { text: "Volume (litres)" }, rangemode: "tozero" },
          yaxis: {
            title: { text: "Pressure (kPa)" },
            range: [0, 1.25 * Math.max(...path.y)],
          },
        },
        note: free
          ? "Only the start and the end are drawn. In between the gas has no single pressure."
          : p.process === "carnot"
            ? "The area inside the loop is the work of one cycle. The dotted lines are the two temperatures."
            : "The area under the curve is the work. Along a dotted line the temperature stays the same.",
      },
      {
        tab: "First law",
        title: "Heat, internal energy and work",
        data: [
          {
            type: "bar",
            name: "Energy",
            x: bars.map(([name]) => name),
            y: bars.map(([, v]) => v),
            marker: { color: bars.map(([, , c]) => c) },
          },
        ],
        layout: {
          xaxis: { title: { text: "Q = ΔU + W" } },
          yaxis: { title: { text: "Energy (J)" } },
          showlegend: false,
        },
        note: "Heat above 0 goes into the gas. Work above 0 is done by the gas.",
      },
    ] satisfies ChartSpec[];
    // Into empty space all three are 0: there would be nothing to see.
    return free ? both.slice(0, 1) : both;
  },
  tables: ({ result: r }) => [
    {
      title: "Each step",
      columns: ["Heat (J)", "ΔU (J)", "Work (J)", "ΔS (J/K)"],
      rows: r.steps.map((s) => [s.name, s.heat, s.energy, s.work, s.entropy] as const),
    },
    {
      title: "The gas",
      columns: ["Pressure (kPa)", "Volume (litres)", "Temperature (K)"],
      rows: r.states.map(
        (s, i) =>
          [i === 0 ? "Start" : `After step ${i}`, s.pressure, s.volume, s.temperature] as const,
      ),
    },
    {
      title: "Entropy, seen two ways",
      columns: ["Value"],
      rows: [
        ["Amount of gas (mol)", r.moles],
        ["Change of entropy (J/K)", r.entropy],
        ["Ways to arrange the molecules: times 10 to the power of", r.arrangements],
      ],
    },
  ],
};
