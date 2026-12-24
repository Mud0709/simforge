/** IB Foundations P14: resistivity, and sensors in a potential divider (Physics B.5). */
import { spec } from "@/lib/fields";
import { choice, COLOURS, compact, traces, whole } from "./build";
import { ohms, rescale, sized } from "./size";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.resistance"];
const S = "ResistanceRequest";
const is =
  (...kinds: string[]) =>
  (v: FormValues) =>
    kinds.includes(v.kind!);
const volts = (v: number) => `${whole(v)} V`;

function answer({ parameters: p, result: r }: R): string {
  const own = sized(r.resistance, ohms);
  if (p.kind === "wire")
    return `Its material, length and thickness set it: this wire has ${own}, so ${volts(p.voltage!)} pushes ${compact(r.current)} A through it. Twice as long would mean twice the resistance. Twice as thick would leave a quarter.`;
  const [what, now, more] =
    p.kind === "thermistor"
      ? ["Temperature sets this one", `at ${whole(p.temperature!)} °C`, "Warmer"]
      : ["Light sets this one", `at ${whole(p.brightness!)} lux`, "Brighter"];
  const fixed = p.measure === "fixed";
  return `${what}: ${now} the sensor has ${own}. It shares the ${volts(p.voltage!)} with a ${sized(p.fixed_resistance!, ohms)} resistor, and the voltmeter across the ${fixed ? "resistor" : "sensor"} reads ${volts(r.output_voltage!)}. ${more} means less resistance, so the reading goes ${fixed ? "up" : "down"}.`;
}

export const resistance: KitModule<R> = {
  groups: [
    {
      legend: "What you test",
      fields: [
        choice(
          S,
          "kind",
          "Component",
          {
            wire: "A wire",
            thermistor: "Thermistor (heat sensor)",
            light: "LDR (light sensor)",
          },
          "A plain wire, or a sensor whose resistance changes with heat or light.",
        ),
        {
          field: spec(S, "resistivity", "Resistivity of the material", "Ω m", {
            slider: null,
            choices: [
              { label: "Copper", value: 1.7e-8 },
              { label: "Constantan", value: 4.9e-7 },
              { label: "Nichrome", value: 1.1e-6 },
            ],
            letter: "ρ",
            plain: "How badly the material itself carries current.",
          }),
          when: is("wire"),
        },
        {
          field: spec(S, "length", "Length", "m", {
            slider: { min: 0.1, max: 5, step: 0.1 },
            letter: "L",
            plain: "How far the current has to go through the wire.",
          }),
          when: is("wire"),
        },
        {
          field: spec(S, "diameter", "Diameter", "mm", {
            slider: { min: 0.1, max: 2, step: 0.1 },
            letter: "d",
            plain: "How thick the wire is.",
          }),
          when: is("wire"),
        },
        {
          field: spec(S, "temperature", "Temperature", "°C", {
            slider: { min: -10, max: 100, step: 1 },
            letter: "T",
            plain: "How hot the thermistor is.",
          }),
          when: is("thermistor"),
        },
        {
          field: spec(S, "brightness", "Brightness", "lux", {
            slider: { min: 1, max: 1000, step: 1 },
            choices: [
              { label: "Dim", value: 10 },
              { label: "Indoors", value: 300 },
              { label: "Cloudy day", value: 2000 },
            ],
            plain: "How much light falls on the sensor.",
          }),
          when: is("light"),
        },
      ],
    },
    {
      legend: "The circuit",
      fields: [
        spec(S, "voltage", "Voltage of the supply", "V", {
          slider: { min: 1, max: 12, step: 0.5 },
          letter: "V",
          plain: "How hard the supply pushes the current.",
        }),
        {
          field: spec(S, "fixed_resistance", "Fixed resistor", "Ω", {
            slider: { min: 100, max: 10000, step: 100 },
            letter: "R",
            plain: "An ordinary resistor in line with the sensor. The two share the voltage.",
          }),
          when: is("thermistor", "light"),
        },
        {
          field: choice(
            S,
            "measure",
            "Voltmeter across",
            {
              fixed: "The fixed resistor",
              sensor: "The sensor",
            },
            "Which of the two you read the voltage of.",
          ),
          when: is("thermistor", "light"),
        },
      ],
    },
    {
      legend: "More settings",
      more: true,
      fields: [
        {
          field: spec(S, "thermistor_at_25", "Thermistor at 25 °C", "Ω", { slider: null }),
          when: is("thermistor"),
        },
        {
          field: spec(S, "thermistor_b", "How strongly it reacts, B", "K", { slider: null }),
          when: is("thermistor"),
        },
        {
          field: spec(S, "ldr_at_10", "LDR at 10 lux", "Ω", { slider: null }),
          when: is("light"),
        },
        {
          field: spec(S, "ldr_gamma", "How strongly it reacts, γ", "", { slider: null }),
          when: is("light"),
        },
      ],
    },
  ],
  tryThis: (v) =>
    v.kind === "wire"
      ? [
          "Change nichrome to copper. Why are cables made of copper?",
          "Make the wire twice as thick. What happens to its resistance?",
          "Make it twice as long and twice as thick. Is the resistance the same as before?",
        ]
      : v.kind === "thermistor"
        ? [
            "Warm it from 20 °C to 80 °C. Does the reading change evenly?",
            "Move the voltmeter to the sensor. Which way does the reading go now when it warms up?",
            "At which temperature do the two resistors share the voltage equally?",
          ]
        : [
            "Turn the light down to 10 lux. What happens to the reading?",
            "A lamp should come on when the voltage is high in the dark. Where does the voltmeter go?",
            "Change the fixed resistor to 10,000 Ω. Where is the sensor most useful now?",
          ],
  before: "Choose a component and run. Its resistance appears here.",
  readings: ({ parameters: p, result: r }) => ({
    items: [
      { label: "Resistance", value: sized(r.resistance, ohms) },
      ...(p.kind === "wire"
        ? [
            { label: "Current", value: r.current, unit: "A" },
            { label: "Cross-section", value: r.area! * 1e6, unit: "mm²" },
            { label: "Power, turned into heat", value: r.power, unit: "W" },
          ]
        : [
            { label: "Voltmeter", value: r.output_voltage!, unit: "V" },
            {
              label:
                p.measure === "fixed" ? "Voltage across the sensor" : "Voltage across the resistor",
              value: p.measure === "fixed" ? r.sensor_voltage! : r.fixed_voltage!,
              unit: "V",
            },
            { label: "Current", value: 1000 * r.current, unit: "mA" },
          ]),
    ],
    how:
      p.kind === "wire" ? "From R = ρL/A and V = IR" : "From a typical sensor's curve and V = IR",
  }),
  answer,
  marks: [
    {
      chart: "Resistance and length",
      phrase: /this wire has [\d.,]+ \S+?(?=,)/,
      trace: "Your wire",
      at: () => 0,
    },
    { chart: "Reading", phrase: /reads [\d.,]+ V/, trace: "Your setting", at: () => 0 },
  ],
  charts: (r) => {
    const { parameters: p, result } = r;
    if (p.kind === "wire") {
      const o = ohms(result.resistance);
      const y = { title: { text: `Resistance (${o.unit})` }, rangemode: "tozero" as const };
      const lines = rescale(r.lines, 1, o.times);
      return [
        {
          tab: "Length",
          title: "Resistance and length",
          data: traces(lines, {
            by_length: { kind: "line", colour: COLOURS.blue },
            here_length: { kind: "dots", colour: COLOURS.orange },
          }),
          layout: { xaxis: { title: { text: "Length (m)" }, rangemode: "tozero" }, yaxis: y },
          note: "A straight line through 0: resistance is proportional to length.",
        },
        {
          tab: "Thickness",
          title: "Resistance and thickness",
          data: traces(lines, {
            by_thickness: { kind: "line", colour: COLOURS.blue },
            here_thickness: { kind: "dots", colour: COLOURS.orange },
          }),
          layout: { xaxis: { title: { text: "Diameter (mm)" }, rangemode: "tozero" }, yaxis: y },
          note: "The area grows with the square of the diameter, so the resistance falls fast.",
        },
      ];
    }
    const o = ohms(result.resistance);
    const xaxis =
      p.kind === "thermistor"
        ? { title: { text: "Temperature (°C)" } }
        : { title: { text: "Brightness (lux)" }, type: "log" as const, dtick: 1 };
    return [
      {
        tab: "Reading",
        title: "Reading of the voltmeter",
        data: traces(r.lines, {
          output: { kind: "line", colour: COLOURS.blue },
          here_output: { kind: "dots", colour: COLOURS.orange },
        }),
        layout: {
          xaxis,
          yaxis: { title: { text: "Voltmeter (V)" }, range: [0, 1.05 * p.voltage!] },
        },
        note:
          p.kind === "light"
            ? "Each step along the bottom is ten times brighter."
            : "The sensor is most useful where this curve is steepest.",
      },
      {
        tab: "Sensor",
        title: "Resistance of the sensor",
        data: traces(rescale(r.lines, 1, o.times), {
          sensor: { kind: "line", colour: COLOURS.green },
          here_sensor: { kind: "dots", colour: COLOURS.orange },
        }),
        layout: {
          xaxis,
          yaxis: { title: { text: `Resistance (${o.unit})` }, rangemode: "tozero" },
        },
        note: "A typical curve, fitted to measurements. It is not a law like V = IR.",
      },
    ];
  },
  tables: ({ parameters: p, result: r }) => [
    {
      title: p.kind === "wire" ? "The wire" : "The potential divider",
      columns: ["Value"],
      rows: [
        ["Resistance (Ω)", r.resistance],
        ...(p.kind === "wire"
          ? ([["Cross-section (m²)", r.area!]] as const)
          : ([
              ["Voltage across the sensor (V)", r.sensor_voltage!],
              ["Voltage across the fixed resistor (V)", r.fixed_voltage!],
            ] as const)),
        ["Current (A)", r.current],
        [p.kind === "wire" ? "Power (W)" : "Power in the sensor (W)", r.power],
      ],
    },
  ],
};
