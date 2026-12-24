/** IB Foundations P13: buoyancy and viscous drag (Physics A.2). */
import { spec } from "@/lib/fields";
import { COLOURS, traces } from "./build";
import { forces, rescale, sized, speeds, times } from "./size";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.fluid"];
const S = "FluidRequest";

/** Viscosity and density of a few fluids at about 20 °C, rounded. */
const FLUIDS = [
  { label: "Water", viscosity: 0.001, density: 1000 },
  { label: "Glycerol", viscosity: 1.4, density: 1260 },
  { label: "Honey", viscosity: 10, density: 1400 },
] as const;

function answer({ parameters: p, result: r }: R): string {
  if (r.direction === "floats")
    return "It doesn't fall at all. The ball is exactly as dense as the fluid, so the buoyancy balances its weight and it stays where you put it.";
  const start =
    r.direction === "sinks"
      ? `It falls at ${sized(r.terminal_speed, speeds)} in the end. `
      : `It doesn't fall: the buoyancy is larger than its weight, so it rises, at ${sized(r.terminal_speed, speeds)} in the end. `;
  const balance =
    r.direction === "sinks"
      ? "Drag grows with speed until drag and buoyancy together balance the weight"
      : "Drag grows with speed until drag and weight together balance the buoyancy";
  const soon = `${balance}. It is 99% of the way there after ${sized(r.settling_time, times)}.`;
  // The two ways a real ball differs: extra drag as the flow gets faster (about 10% near a
  // Reynolds number of 1), and the fluid it has to set moving, half its own volume of it.
  const slower = r.reynolds >= 0.1;
  const later = p.fluid_density! > p.ball_density! / 4;
  const real =
    slower && later
      ? " A real ball would be a little slower and take longer to get there."
      : slower
        ? " A real ball would be a little slower: Stokes' law is best for very slow flow."
        : later
          ? " A real ball takes longer, because it has to set fluid moving too."
          : "";
  return r.stokes_fits
    ? start + soon + real
    : `${start}${balance}. But that is too fast for Stokes' law: a real ball would be slower.`;
}

export const fluid: KitModule<R> = {
  groups: [
    {
      legend: "The ball",
      fields: [
        spec(S, "radius", "Radius", "mm", {
          slider: { min: 0.1, max: 3, step: 0.1 },
          letter: "r",
          plain: "The size of the ball, from its middle to its edge.",
        }),
        spec(S, "ball_density", "Density of the ball", "kg/m³", {
          slider: { min: 100, max: 12000, step: 100 },
          choices: [
            { label: "Wood", value: 700 },
            { label: "Glass", value: 2500 },
            { label: "Steel", value: 7800 },
          ],
          letter: "ρb",
          plain: "How heavy the ball is for its size.",
        }),
      ],
    },
    {
      legend: "The fluid",
      fields: [
        spec(S, "viscosity", "Viscosity", "Pa s", {
          slider: { min: 0.1, max: 10, step: 0.1 },
          choices: FLUIDS.map((f) => ({ label: f.label, value: f.viscosity })),
          letter: "η",
          plain: "How thick and sticky the fluid is. Honey is far stickier than water.",
        }),
        spec(S, "fluid_density", "Density of the fluid", "kg/m³", {
          slider: { min: 500, max: 2000, step: 10 },
          letter: "ρf",
          plain: "How heavy the fluid is for its size.",
        }),
      ],
    },
    {
      legend: "More settings",
      more: true,
      fields: [spec(S, "gravity", "Gravitational field strength", "N/kg", { slider: null })],
    },
  ],
  // Choosing a fluid by name brings its density along, unless the student has set their own.
  adjust: (v, changed) => {
    const known = FLUIDS.find((f) => f.viscosity === Number(v.viscosity));
    const own = !FLUIDS.some((f) => f.density === Number(v.fluid_density));
    return changed === "viscosity" && known && !own ? { fluid_density: String(known.density) } : {};
  },
  tryThis: [
    "Double the radius. How many times faster does the ball fall?",
    "Drop the ball in honey instead. What changes, and what stays the same?",
    "Let go of a wooden ball. Which way does it move?",
    "Make the ball as dense as the fluid. What happens?",
  ],
  before: "Choose a ball and a fluid and run. Its forces and its speed appear here.",
  readings: ({ result: r }) => {
    const force = (v: number) => sized(v, forces);
    return {
      items: [
        { label: "Terminal speed", value: sized(r.terminal_speed, speeds) },
        { label: "Weight", value: force(r.weight) },
        { label: "Buoyancy", value: force(r.buoyancy) },
        { label: "Drag at the terminal speed", value: force(r.drag) },
      ],
      how: "From Fb = ρVg and Stokes' law, Fd = 6πηrv",
    };
  },
  answer,
  marks: [
    {
      chart: "Speed",
      phrase: /99% of the way there after [\d.,]+ \S?s/,
      trace: "Speed",
      // The time constant is a sixth of the graph, and 99% takes ln 100 of them.
      at: ({ x }) => (Math.log(100) / 6) * (x.length - 1),
    },
  ],
  charts: (r) => {
    const t = times(r.result.settling_time);
    const v = speeds(r.result.terminal_speed || 1);
    const f = forces(Math.max(r.result.weight, r.result.buoyancy));
    const time = { title: { text: `Time (${t.unit})` }, rangemode: "tozero" as const };
    return [
      {
        tab: "Speed",
        title: "Speed of the ball",
        data: traces(rescale(r.lines, t.times, v.times), {
          speed: { kind: "line", colour: COLOURS.blue },
          terminal: { kind: "line", colour: COLOURS.grey, dash: "dash" },
        }),
        layout: {
          xaxis: time,
          yaxis: { title: { text: `Speed (${v.unit})` }, rangemode: "tozero" },
        },
        note: "It speeds up less and less, because the drag grows.",
      },
      {
        tab: "Forces",
        title: "Forces on the ball",
        data: traces(rescale(r.lines, t.times, f.times), {
          weight: { kind: "line", colour: COLOURS.purple },
          buoyancy: { kind: "line", colour: COLOURS.green },
          drag: { kind: "line", colour: COLOURS.orange },
        }),
        layout: {
          xaxis: time,
          yaxis: { title: { text: `Size of the force (${f.unit})` }, rangemode: "tozero" },
        },
        note:
          r.result.direction === "rises"
            ? "In the end, drag plus weight equals the buoyancy."
            : "In the end, drag plus buoyancy equals the weight.",
      },
    ];
  },
  tables: ({ result: r }) => [
    {
      title: "Forces and speed",
      columns: ["Value"],
      rows: [
        ["Weight (N)", r.weight],
        ["Buoyancy (N)", r.buoyancy],
        ["Weight minus buoyancy (N)", r.net_force],
        ["Drag at the terminal speed (N)", r.drag],
        ["Terminal speed (m/s)", r.terminal_speed],
        ["Time to 63% of it (s)", r.time_constant],
        ["Time to 99% of it (s)", r.settling_time],
        ["Reynolds number", r.reynolds],
        ["Stokes' law fits", r.reynolds < 0.1 ? "yes" : r.reynolds < 1 ? "roughly" : "no"],
      ],
    },
  ],
};
