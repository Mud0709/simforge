/** IB Foundations P24: torque, rolling and angular momentum (Physics A.4, HL). */
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, traces } from "./build";
import type { ChartSpec, FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.rotation"];
const S = "RotationRequest";
const SHAPES = {
  solid_ball: "Solid ball",
  hollow_ball: "Hollow ball",
  cylinder: "Solid cylinder",
  hoop: "Hoop",
} as const;
const on = (motion: string) => (v: FormValues) => v.motion === motion;
export const shapeOf = (r: R) => SHAPES[r.parameters.shape!].toLowerCase();

function answer(r: R): string {
  const body = shapeOf(r);
  const { slope: s, axle: a } = r.result;
  if (a) {
    if (a.torque === 0)
      return `The ${body} doesn't turn. ${r.parameters.force === 0 ? "Nothing pushes it" : "The force points along the line to the axle, so it has no torque"}, and without a torque the angular momentum stays 0.`;
    const pushed = `The push gets the ${body} to ${num(a.angular_speed)} rad/s`;
    const same = `${num(a.angular_momentum)} kg m²/s`;
    return r.parameters.added_mass === 0
      ? `${pushed}. Then no torque acts any more, so it keeps turning like that with an angular momentum of ${same}.`
      : `${pushed}. Clay on the rim makes it harder to turn, so it slows down to ${num(a.angular_speed_after)} rad/s. Its angular momentum stays ${same}.`;
  }
  const down = `in ${num(s!.time)} s and arrives at ${num(s!.speed)} m/s`;
  if (r.parameters.friction === 0)
    return `Without friction the ${body} doesn't start to turn. It slides down ${down}, like any other body.`;
  if (!s!.rolls)
    return `The ${body} slips, because rolling would need a friction coefficient of ${num(s!.needed_friction)}. It comes down ${down}. Slipping turns ${num((100 * s!.heat) / s!.potential, 2)}% of its energy into heat.`;
  return `The ${body} rolls down ${down}. Without friction it would slide and reach ${num(s!.slide_speed)} m/s. Rolling puts ${num((100 * s!.rotational) / s!.potential, 2)}% of the energy into turning, and the less a body needs for that, the faster it is.`;
}

export const rotation: KitModule<R> = {
  groups: [
    {
      legend: "What happens",
      fields: [
        choice(
          S,
          "motion",
          "The body",
          { slope: "Rolls down a slope", axle: "Is turned on an axle" },
          "Rolling uses torque, the axle shows angular momentum.",
        ),
        choice(
          S,
          "shape",
          "Shape",
          SHAPES,
          "It decides how far from the axis the mass sits: a hoop has all of it at the rim.",
        ),
      ],
    },
    {
      legend: "How it moves",
      fields: [
        {
          field: spec(S, "angle", "Angle of the slope", "°", {
            slider: { min: 2, max: 60, step: 1 },
            letter: "θ",
            plain: "How steep it is.",
          }),
          when: on("slope"),
        },
        {
          field: spec(S, "friction", "Friction coefficient", "", {
            slider: { min: 0, max: 1, step: 0.01 },
            letter: "μ",
            plain: "The grip. Friction is what makes the body turn; with too little it slips.",
          }),
          when: on("slope"),
        },
        {
          field: spec(S, "length", "Length of the slope", "m", {
            slider: { min: 1, max: 20, step: 0.5 },
            letter: "s",
            plain: "The way down, along the slope.",
          }),
          when: on("slope"),
        },
        {
          field: spec(S, "force", "Force on the rim", "N", {
            slider: { min: 0, max: 10, step: 0.1 },
            letter: "F",
            plain: "Turns the body while the push lasts.",
          }),
          when: on("axle"),
        },
        {
          field: spec(S, "force_angle", "Angle of the force", "°", {
            slider: { min: 0, max: 180, step: 5 },
            letter: "θ",
            plain: "From the line out of the axle. 90° pushes along the rim and turns it best.",
          }),
          when: on("axle"),
        },
        {
          field: spec(S, "push_time", "How long it pushes", "s", {
            slider: { min: 0.5, max: 5, step: 0.1 },
            letter: "Δt",
            plain: "Then the clay lands, and nothing turns the body any more.",
          }),
          when: on("axle"),
        },
        {
          field: spec(S, "added_mass", "Clay that lands on the rim", "kg", {
            slider: { min: 0, max: 5, step: 0.1 },
            plain: "It falls straight down and sticks. 0 for none.",
          }),
          when: on("axle"),
        },
      ],
    },
    {
      legend: "The body",
      fields: [
        spec(S, "mass", "Mass", "kg", {
          slider: { min: 0.5, max: 20, step: 0.5 },
          letter: "m",
          plain: "How much matter it has.",
        }),
        spec(S, "radius", "Radius", "m", {
          slider: { min: 0.05, max: 1, step: 0.05 },
          letter: "r",
          plain: "From its centre to its rim.",
        }),
      ],
    },
  ],
  tryThis: (v) =>
    v.motion === "axle"
      ? [
          "Compare the hoop with the solid ball. Why does the same push turn it more slowly?",
          "Set the angle of the force to 30°. What happens to the torque?",
          "How much clay halves the angular speed?",
          "Double the push time. Which of the numbers double?",
        ]
      : [
          "Race the hoop against the solid ball. Which wins, and by how much?",
          "Double the mass, then the radius. Does either change the time?",
          "Lower the friction until the ball starts to slip.",
          "Make the slope steeper. Why does the ball need more friction?",
        ],
  before: "Choose a body and what happens to it, then run. It moves here.",
  readings: ({ result: { slope: s, axle: a, inertia } }) => ({
    items: s
      ? [
          { label: "Moment of inertia", value: inertia, unit: "kg m²" },
          { label: "Acceleration", value: s.acceleration, unit: "m/s²" },
          { label: "Speed at the bottom", value: s.speed, unit: "m/s" },
          { label: "Friction coefficient it needs", value: s.needed_friction },
        ]
      : [
          { label: "Moment of inertia", value: inertia, unit: "kg m²" },
          { label: "Torque", value: a!.torque, unit: "N m" },
          { label: "Angular momentum", value: a!.angular_momentum, unit: "kg m²/s" },
          { label: "Angular speed at the end", value: a!.angular_speed_after, unit: "rad/s" },
        ],
    how: "Exact formulas",
    about: {
      ...(s && { friction: "Friction coefficient it needs" }),
      ...(a && { added_mass: "Angular speed at the end" }),
      mass: "Moment of inertia",
      radius: "Moment of inertia",
    },
  }),
  answer,
  marks: [
    {
      chart: "Way down the slope",
      phrase: /in [\d.,]+ s/,
      trace: "This body",
      at: (line) => line.y.findIndex((y) => Number(y) >= Number(line.y.at(-1))),
    },
    { chart: "Angular speed", phrase: /to [\d.,]+ rad\/s/, trace: "Angular speed", at: () => 1 },
    {
      chart: "Angular speed",
      phrase: /slows down to [\d.,]+ rad\/s/,
      trace: "Angular speed",
      at: () => 3,
    },
  ],
  charts: ({ lines, parameters: p, result: { slope: s, axle: a } }): ChartSpec[] => {
    if (!s) {
      const time = { title: { text: "Time (s)" } };
      return [
        {
          tab: "Speed",
          title: "Angular speed",
          data: traces(lines, { speed: { kind: "line", colour: COLOURS.orange } }),
          layout: { xaxis: time, yaxis: { title: { text: "Angular speed (rad/s)" } } },
          note: "The slope is the angular acceleration. The step down is the clay landing.",
        },
        {
          tab: "Momentum",
          title: "Momentum of the rotation",
          data: traces(lines, { momentum: { kind: "line", colour: COLOURS.blue } }),
          layout: { xaxis: time, yaxis: { title: { text: "Angular momentum (kg m²/s)" } } },
          note: `While the push lasts it grows by the torque times the time, ${num(a!.impulse)} N m s. The clay doesn't change it.`,
        },
      ];
    }
    const own = lines.map((l) => (l.id === p.shape ? { ...l, id: "own", label: "This body" } : l));
    const parts = [
      ["Moving along", s.translational],
      ["Turning", s.rotational],
      ["Heat from slipping", s.heat],
    ] as const;
    return [
      {
        tab: "Race",
        title: "Way down the slope",
        data: traces(own, {
          slide: { kind: "line", colour: COLOURS.grey, dash: "dash" },
          solid_ball: { kind: "line", colour: COLOURS.blue },
          cylinder: { kind: "line", colour: COLOURS.green },
          hollow_ball: { kind: "line", colour: COLOURS.purple },
          hoop: { kind: "line", colour: COLOURS.brown },
          own: { kind: "line", colour: COLOURS.orange },
        }),
        layout: {
          xaxis: { title: { text: "Time (s)" } },
          yaxis: { title: { text: "Distance (m)" }, rangemode: "tozero" },
        },
        note: "All with the same friction. Mass and radius make no difference, only the shape does.",
      },
      {
        tab: "Energy",
        title: "Where the energy goes",
        data: [
          {
            type: "bar",
            name: "Energy",
            x: parts.map(([name]) => name),
            y: parts.map(([, joules]) => joules),
            marker: { color: [COLOURS.orange, COLOURS.purple, COLOURS.grey] },
          },
        ],
        layout: {
          xaxis: { title: { text: "At the bottom" } },
          yaxis: { title: { text: "Energy (J)" } },
          showlegend: false,
        },
        note: `Together they are the ${num(s.potential)} J that gravity gave.`,
      },
    ];
  },
  tables: ({ result: { slope: s, axle: a, inertia, inertia_factor: k } }) => [
    {
      title: "The body",
      columns: ["Value"],
      rows: [
        ["Moment of inertia I (kg m²)", inertia],
        ["I ÷ mr²", k],
      ],
    },
    s
      ? {
          title: "Down the slope",
          columns: ["Value"],
          rows: [
            ["Rolls without slipping", s.rolls ? "yes" : "no"],
            ["Friction force (N)", s.friction_force],
            ["Its torque (N m)", s.torque],
            ["Acceleration (m/s²)", s.acceleration],
            ["Angular acceleration (rad/s²)", s.angular_acceleration],
            ["Time (s)", s.time],
            ["Speed at the bottom (m/s)", s.speed],
            ["Angular speed there (rad/s)", s.angular_speed],
            ["Angular momentum there (kg m²/s)", s.angular_momentum],
          ],
        }
      : {
          title: "On the axle",
          columns: ["After the push", "With the clay"],
          rows: [
            ["Moment of inertia (kg m²)", inertia, a!.inertia_after],
            ["Angular speed (rad/s)", a!.angular_speed, a!.angular_speed_after],
            ["Angular momentum (kg m²/s)", a!.angular_momentum, a!.angular_momentum],
            ["Kinetic energy (J)", a!.energy, a!.energy_after],
          ],
        },
    ...(a
      ? [
          {
            title: "The push",
            columns: ["Value"],
            rows: [
              ["Torque (N m)", a.torque],
              ["Angular acceleration (rad/s²)", a.angular_acceleration],
              ["Angle turned (rad)", a.turned],
              ["Angular impulse (N m s)", a.impulse],
            ] as [string, number][],
          },
        ]
      : []),
  ],
};
