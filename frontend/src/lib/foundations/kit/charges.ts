/** IB Foundations P16: Coulomb's law and the electric field of two charges (Physics D.2). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { COLOURS, traces, whole } from "./build";
import { forces, sized } from "./size";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.charges"];
const S = "ChargesRequest";

/** The field and the potential at P. Where two cancel, rounding leaves a trace: that is shown as 0. */
export function atPoint({ parameters: p, result: r }: Pick<R, "parameters" | "result">) {
  const [one, two] = [Math.hypot(...r.field_1), Math.hypot(...r.field_2)];
  const [x, y] = [p.point_x! / 100, p.point_y! / 100];
  const volts = one * Math.hypot(x, y) + two * Math.hypot(x - p.distance! / 100, y);
  const none = r.field_strength < 1e-9 * (one + two);
  return {
    field: none ? [0, 0] : r.field,
    strength: none ? 0 : r.field_strength,
    potential: Math.abs(r.potential) < 1e-9 * volts ? 0 : r.potential,
  };
}

function answer({ parameters: p, result: r }: R): string {
  const force = `The charges ${r.attract ? "pull each other together" : "push each other apart"} with ${sized(r.force, forces)}.`;
  if (r.zero_at === null)
    return `The field of these two charges is zero nowhere. They are equal and opposite: between them both fields point the same way, and outside the nearer charge always wins. ${force}`;
  const at = `${whole(Math.abs(r.zero_at))} cm from charge 1`;
  if (!r.attract) {
    const closer =
      Math.abs(p.charge_1!) === Math.abs(p.charge_2!)
        ? "halfway, because the charges are equal"
        : "closer to the smaller charge";
    return `The field is zero between the charges, ${at}. There the two fields are equally strong and point opposite ways. That place is ${closer}. ${force}`;
  }
  const small = Math.abs(p.charge_1!) < Math.abs(p.charge_2!) ? 1 : 2;
  return `The field is zero outside the charges, beyond charge ${small} and ${at}. There the smaller charge is nearer, which makes up for its size, and the two fields point opposite ways. ${force}`;
}

const charge = { slider: { min: -10, max: 10, step: 0.5 } };
const place = { slider: { min: -10, max: 20, step: 0.5 } };

/** The three stretches of the line through the charges as one, broken at each charge. */
function broken(lines: R["lines"], id: "field" | "potential") {
  const parts = ["left", "between", "right"].map((s) => lines.find((l) => l.id === `${id}_${s}`)!);
  const join = (axis: "x" | "y") =>
    parts.flatMap((l, i): (number | null)[] => (i ? [null, ...l[axis]] : l[axis]));
  return { x: join("x"), y: join("y"), parts };
}
/** A graph that shoots up at each charge is cut off where it still shows its shape. */
function cut(parts: R["lines"], d: number): [number, number] {
  const away = (x: number) => Math.min(Math.abs(x), Math.abs(x - d)) > 0.2 * d;
  const shown = parts.flatMap((l) => l.y.filter((_, i) => away(l.x[i]!)));
  const [low, high] = [Math.min(0, ...shown), Math.max(0, ...shown)];
  return [low - 0.08 * (high - low), high + 0.08 * (high - low)];
}

export const charges: KitModule<R> = {
  groups: [
    {
      legend: "The charges",
      fields: [
        spec(S, "charge_1", "Charge 1", "nC", {
          ...charge,
          letter: "q₁",
          plain: "A minus sign makes it negative. Equal signs push, opposite signs pull.",
        }),
        spec(S, "charge_2", "Charge 2", "nC", {
          ...charge,
          letter: "q₂",
          plain: "A nanocoulomb (nC) is a billionth of a coulomb.",
        }),
        spec(S, "distance", "Distance between them", "cm", {
          slider: { min: 1, max: 20, step: 0.5 },
          letter: "r",
          plain: "From the middle of one charge to the middle of the other.",
        }),
      ],
    },
    {
      legend: "Your point P",
      fields: [
        spec(S, "point_x", "From charge 1 towards charge 2", "cm", {
          ...place,
          letter: "x",
          plain: "How far P is to the right of charge 1.",
        }),
        spec(S, "point_y", "Above the line through them", "cm", {
          slider: { min: -10, max: 10, step: 0.5 },
          letter: "y",
          plain: "0 puts P on the line. A minus sign puts it below.",
        }),
      ],
    },
  ],
  tryThis: [
    "Make charge 2 negative. Where does the place without a field go, and why can't it stay between them?",
    "Double the distance. What happens to the force?",
    "Make the charges equal and opposite, and put P halfway. Is the field zero there? Is the potential?",
    "Double charge 1 only. Is the force on charge 1 now different from the force on charge 2?",
  ],
  before: "Set the two charges and run. The field between and around them appears here.",
  readings: ({ parameters, result: r }) => ({
    items: [
      { label: "Force on each charge", value: r.force * 1e6, unit: "µN" },
      { label: "Field at P", value: atPoint({ parameters, result: r }).strength, unit: "N/C" },
      {
        label: "Potential at P (HL)",
        value: atPoint({ parameters, result: r }).potential,
        unit: "V",
      },
      { label: "Potential energy of the pair (HL)", value: r.energy * 1e6, unit: "µJ" },
    ],
    how: "Exact for point charges",
  }),
  answer,
  marks: [
    {
      chart: "The field",
      phrase: /[\d.,]+ cm from charge 1/,
      trace: "Field is zero",
      at: () => 0,
    },
  ],
  charts: ({ parameters: p, result: r, lines }) => {
    const far = r.zero_at !== null && !lines.some((l) => l.id === "zero");
    const [field, volts] = [broken(lines, "field"), broken(lines, "potential")];
    const x = { title: { text: "Distance from charge 1 (cm)" } };
    const line = (name: string, { x: xs, y: ys }: typeof field, colour: string) => ({
      x: xs,
      y: ys,
      name,
      mode: "lines" as const,
      connectgaps: false,
      line: { color: colour },
    });
    const breaks = `The line breaks at the charges, at 0 and ${whole(p.distance!)} cm, where the numbers grow without limit.`;
    return [
      {
        tab: "Field",
        title: "The field along the line through the charges",
        data: [
          line("Field", field, COLOURS.blue),
          ...traces(lines, { zero: { kind: "dots", colour: INK } }),
        ],
        layout: {
          xaxis: x,
          yaxis: {
            title: { text: "Field to the right (N/C)" },
            range: cut(field.parts, p.distance!),
          },
        },
        note: `Above 0 the field points to the right, below 0 to the left. ${breaks}${far ? " The place without a field is too far away for this graph." : ""}`,
      },
      {
        tab: "Potential (HL)",
        title: "The potential along the line through the charges",
        data: [line("Potential", volts, COLOURS.purple)],
        layout: {
          xaxis: x,
          yaxis: { title: { text: "Potential (V)" }, range: cut(volts.parts, p.distance!) },
        },
        note: `The field is how steeply this line falls. ${breaks}`,
      },
    ];
  },
  tables: ({ parameters, result: r }) => [
    {
      title: "The field at P",
      columns: ["To the right (N/C)", "Up (N/C)", "Size (N/C)"],
      rows: [
        ["From charge 1", ...r.field_1, Math.hypot(...r.field_1)],
        ["From charge 2", ...r.field_2, Math.hypot(...r.field_2)],
        [
          "Together",
          ...atPoint({ parameters, result: r }).field,
          atPoint({ parameters, result: r }).strength,
        ],
      ],
    },
    {
      title: "The rest",
      columns: ["Value"],
      rows: [
        ["Force on each charge (N)", r.force],
        ["The charges", r.attract ? "attract" : "repel"],
        ["Field is zero at, from charge 1 towards charge 2 (cm)", r.zero_at ?? "nowhere"],
        ["Potential at P (V)", atPoint({ parameters, result: r }).potential],
        ["Potential energy of the pair (J)", r.energy],
      ],
    },
  ],
};
