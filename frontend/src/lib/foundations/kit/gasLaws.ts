/** IB Foundations P7: the gas laws (Physics B.3). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { choice, COLOURS, distinct, near, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.gas_laws"];
const S = "GasLawsRequest";
const litres = (v: number, sig = 3) => {
  const n = whole(v, sig);
  return `${n} ${n === "1" ? "litre" : "litres"}`;
};

function answer({ parameters: p, result: { before: b, after: a } }: R): string {
  const [p0, p1] = distinct([b.pressure, a.pressure]) as [string, string];
  const [t0, t1] = distinct([b.temperature, a.temperature]) as [string, string];
  if (near(a.volume, b.volume) && near(a.temperature, b.temperature))
    return `Nothing happens, because the gas ends as it started: ${litres(b.volume)} at ${p0} kPa and ${t0} K.`;
  const smaller = a.volume < b.volume;
  if (p.keep === "temperature")
    return `When you ${smaller ? "squeeze the gas" : "let the gas expand"} to ${litres(a.volume)}, the pressure ${smaller ? "rises" : "falls"} from ${p0} to ${p1} kPa, because its particles hit the walls ${smaller ? "more" : "less"} often. The temperature stays at ${t0} K, so they move no faster or slower.`;
  if (p.keep === "pressure")
    return smaller
      ? `When you squeeze the gas to ${litres(a.volume)} at the same pressure, it has to cool from ${t0} to ${t1} K. Its particles then hit the walls more often but less hard, so the pressure stays at ${p0} kPa.`
      : `When you heat the gas from ${t0} to ${t1} K at the same pressure, it expands to ${litres(a.volume)}. Its particles hit the walls harder but less often, so the pressure stays at ${p0} kPa.`;
  const hotter = a.temperature > b.temperature;
  return `When you ${hotter ? "heat" : "cool"} the gas from ${t0} to ${t1} K in a closed box, the pressure ${hotter ? "rises" : "falls"} from ${p0} to ${p1} kPa. Its particles move ${hotter ? "faster, so they hit the walls harder and more often" : "slower, so they hit the walls less hard and less often"}.`;
}

export const gasLaws: KitModule<R> = {
  groups: [
    {
      legend: "The change",
      fields: [
        choice(
          S,
          "keep",
          "Keep the same",
          {
            temperature: "Temperature",
            pressure: "Pressure",
            volume: "Volume",
          },
          "One of the three stays fixed while the other two change.",
        ),
        {
          field: spec(S, "new_volume", "New volume", "litres", {
            slider: { min: 0.2, max: 6, step: 0.1 },
            letter: "V₂",
            plain: "How much space the gas gets.",
          }),
          when: (v) => v.keep !== "volume",
        },
        {
          field: spec(S, "new_temperature", "New temperature", "K", {
            slider: { min: 50, max: 1000, step: 10 },
            letter: "T₂",
            plain: "How hot you make it. 0 °C is 273 K.",
          }),
          when: (v) => v.keep === "volume",
        },
      ],
    },
    {
      legend: "The gas at the start",
      fields: [
        spec(S, "pressure", "Pressure", "kPa", {
          slider: { min: 20, max: 500, step: 5 },
          letter: "p₁",
          plain: "How hard the gas pushes on its walls. Air around you is at about 100 kPa.",
        }),
        spec(S, "volume", "Volume", "litres", {
          slider: { min: 0.2, max: 6, step: 0.1 },
          letter: "V₁",
          plain: "How much space it has at the start.",
        }),
        spec(S, "temperature", "Temperature", "K", {
          slider: { min: 50, max: 1000, step: 10 },
          letter: "T₁",
          plain: "How hot it is at the start, in kelvin. 300 K is 27 °C.",
        }),
      ],
    },
  ],
  tryThis: [
    "Halve the volume at the same temperature, then halve it again. What does the pressure do?",
    "Keep the volume and double the temperature in kelvin. What happens to the pressure?",
    "Heat the gas from 27 °C to 54 °C. Remember to change to kelvin: does the pressure double?",
  ],
  before: "Choose what stays the same and run. The gas before and after appears here.",
  readings: ({ result: { after: a, moles } }) => ({
    items: [
      { label: "Pressure after", value: a.pressure, unit: "kPa" },
      { label: "Volume after", value: litres(a.volume) },
      { label: "Temperature after", value: a.temperature, unit: "K" },
      { label: "Amount of gas", value: moles, unit: "mol" },
    ],
    how: "From pV = nRT for an ideal gas",
  }),
  answer,
  marks: [
    {
      chart: "Pressure and volume",
      phrase: /from [\d.,]*\d/,
      trace: "Before and after",
      at: () => 0,
    },
    {
      chart: "Pressure and volume",
      phrase: /from [\d.,]+ to [\d.,]+ (?:kPa|K)/,
      trace: "Before and after",
      at: () => 1,
    },
  ],
  charts: (r) => [
    {
      tab: "Graph",
      title: "Pressure and volume",
      data: traces(r.lines, {
        before_curve: { kind: "line", colour: COLOURS.blue, dash: "dash" },
        after_curve: { kind: "line", colour: COLOURS.orange, dash: "dash" },
        path: { kind: "line", colour: COLOURS.green },
        states: { kind: "dots", colour: INK },
      }),
      layout: {
        xaxis: { title: { text: "Volume (litres)" }, rangemode: "tozero" },
        yaxis: { title: { text: "Pressure (kPa)" }, rangemode: "tozero" },
      },
      names: Object.fromEntries(
        r.lines
          .filter((l) => l.id.endsWith("_curve"))
          .map((l) => [l.label, l.label.replace("All states at ", "")]),
      ),
    },
  ],
  tables: ({ result: { before: b, after: a, moles, particles } }) => [
    {
      title: "Before and after",
      columns: ["Before", "After"],
      rows: [
        ["Pressure (kPa)", b.pressure, a.pressure],
        ["Volume (litres)", b.volume, a.volume],
        ["Temperature (K)", b.temperature, a.temperature],
        ["Temperature (°C)", b.temperature - 273.15, a.temperature - 273.15],
        ["Average kinetic energy of a particle (J)", b.particle_energy, a.particle_energy],
      ],
    },
    {
      title: "How much gas",
      columns: ["Value"],
      rows: [
        ["Amount (mol)", moles],
        ["Number of particles", particles],
      ],
    },
  ],
};
