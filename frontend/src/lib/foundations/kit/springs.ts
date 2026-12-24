/** IB Foundations P12: springs (Physics A.2 and A.3). */
import { spec } from "@/lib/fields";
import { choice, COLOURS, traces, whole } from "./build";
import { sized, speeds, times } from "./size";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.springs"];
const S = "SpringsRequest";
const hang = (v: FormValues) => v.situation === "hang";
const launch = (v: FormValues) => v.situation === "launch";
const joules = (v: number) => `${whole(v)} J`;

function answer({ parameters: p, result: r }: R): string {
  const cm = `${whole(100 * r.extension)} cm`;
  if (p.situation === "hang")
    return `The spring stores ${joules(r.stored_energy)}. A load of ${whole(r.weight!)} N stretches it by ${cm}, until its pull balances the weight. Lowering the load gave up twice as much energy, ${joules(r.lost_height_energy!)}: your hand took the other half.`;
  if (r.extension === 0)
    return "The spring stores nothing, because it is not squeezed. The trolley stays where it is.";
  return `The spring stores ${joules(r.stored_energy)} when you squeeze it by ${cm}. It gives all of that to the trolley, which leaves at ${sized(r.launch_speed!, speeds)}.`;
}

export const springs: KitModule<R> = {
  groups: [
    {
      legend: "The spring",
      fields: [
        choice(
          S,
          "situation",
          "What it does",
          {
            hang: "Holds a load",
            launch: "Pushes a trolley away",
          },
          "Hang something on the spring, or squeeze it and let go.",
        ),
        spec(S, "spring_constant", "Spring constant", "N/m", {
          slider: { min: 10, max: 200, step: 5 },
          letter: "k",
          plain: "How stiff the spring is: the force for each metre of stretch.",
        }),
        spec(S, "mass", "Mass of the load or trolley", "kg", {
          slider: { min: 0.1, max: 2, step: 0.1 },
          letter: "m",
          plain: "How much matter is on the spring.",
        }),
        {
          field: spec(S, "squeeze", "How far it is squeezed", "cm", {
            slider: { min: 0, max: 20, step: 1 },
            letter: "x",
            plain: "How much shorter you push the spring before you let go.",
          }),
          when: launch,
        },
      ],
    },
    {
      legend: "More settings",
      more: true,
      fields: [
        {
          field: spec(S, "gravity", "Gravitational field strength", "N/kg", { slider: null }),
          when: hang,
        },
      ],
    },
  ],
  tryThis: (v) =>
    hang(v)
      ? [
          "Double the mass. What happens to the stretch, and what to the stored energy?",
          "Take a spring twice as stiff. Does it store more energy under the same load?",
          "Find the mass that stretches the spring by 20 cm.",
        ]
      : [
          "Squeeze the spring twice as far. How much faster does the trolley leave?",
          "Make the trolley four times as heavy. What happens to its speed, and to its energy?",
          "Which gives more speed: a spring twice as stiff, or a squeeze twice as far?",
        ],
  before: "Choose what the spring does and run. Its force and energy appear here.",
  readings: ({ parameters: p, result: r }) => ({
    items: [
      p.situation === "hang"
        ? { label: "Stretch", value: 100 * r.extension, unit: "cm" }
        : { label: "Speed of the trolley", value: r.launch_speed!, unit: "m/s" },
      { label: "Force of the spring", value: r.force, unit: "N" },
      { label: "Stored energy", value: r.stored_energy, unit: "J" },
      p.situation === "hang"
        ? { label: "Energy given up by the load", value: r.lost_height_energy!, unit: "J" }
        : {
            label: "Time to leave the spring",
            value: r.launch_time === null ? "never" : sized(r.launch_time!, times),
          },
    ],
    how: "From F = kx and E = ½kx²",
  }),
  answer,
  marks: [
    {
      chart: "Force against",
      phrase: /(?:stretches|squeeze) it by [\d.,]+ cm/,
      trace: "Your spring",
      at: () => 0,
    },
    { chart: "Stored energy", phrase: /stores [\d.,]+ J/, trace: "Your spring", at: () => 0 },
  ],
  charts: (r) => {
    const x = r.parameters.situation === "hang" ? "Stretch (cm)" : "Squeeze (cm)";
    return [
      {
        tab: "Force",
        title: `Force against ${r.parameters.situation === "hang" ? "stretch" : "squeeze"}`,
        data: traces(r.lines, {
          stored: { kind: "area", colour: COLOURS.money },
          force: { kind: "line", colour: COLOURS.blue },
          here: { kind: "dots", colour: COLOURS.orange },
        }),
        layout: {
          xaxis: { title: { text: x }, rangemode: "tozero" },
          yaxis: { title: { text: "Force of the spring (N)" }, rangemode: "tozero" },
        },
        note: "The steepness is the spring constant k. The shaded triangle is the stored energy.",
      },
      {
        tab: "Energy",
        title: "Stored energy",
        data: traces(r.lines, {
          energy: { kind: "line", colour: COLOURS.green },
          energy_here: { kind: "dots", colour: COLOURS.orange },
        }),
        layout: {
          xaxis: { title: { text: x }, rangemode: "tozero" },
          yaxis: { title: { text: "Stored energy (J)" }, rangemode: "tozero" },
        },
        note: "Twice as far means four times the energy.",
      },
      ...(r.parameters.situation === "launch" && r.result.launch_time
        ? [
            {
              tab: "Speed",
              title: "Speed of the trolley",
              data: traces(r.lines, { speed: { kind: "line", colour: COLOURS.blue } }),
              layout: {
                showlegend: false,
                xaxis: { title: { text: "Time (s)" }, rangemode: "tozero" as const },
                yaxis: { title: { text: "Speed (m/s)" }, rangemode: "tozero" as const },
              },
              note: "The push gets weaker as the spring opens. After it lets go, the speed stays.",
            },
          ]
        : []),
    ];
  },
  tables: ({ parameters: p, result: r }) => [
    {
      title: "The spring",
      columns: ["Value"],
      rows: [
        [p.situation === "hang" ? "Stretch (m)" : "Squeeze (m)", r.extension],
        ["Force (N)", r.force],
        ["Stored energy, ½kx² (J)", r.stored_energy],
        ["The same from 1000 thin strips (J)", r.strips_energy],
        ...(p.situation === "hang"
          ? ([
              ["Weight of the load (N)", r.weight!],
              ["Energy given up by the load, mgx (J)", r.lost_height_energy!],
            ] as const)
          : ([
              ["Speed of the trolley (m/s)", r.launch_speed!],
              ["Time to leave the spring (s)", r.launch_time ?? "never"],
            ] as const)),
      ],
    },
  ],
};
