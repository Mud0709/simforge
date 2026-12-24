import type { SliderRange } from "@/lib/workspace/slider";
import type { CollisionDisc, DiscsRequest } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/**
 * The discs form's fields (roadmap 4.2), with bounds and defaults from the contract. A disc's
 * fields have bounds but no default (the request's default list supplies them), so they are
 * built here from the schema's bounds, as the line view's blocks are.
 */
export const DISCS_FIELDS = [
  spec("DiscsRequest", "box_width", "Box width L_x", "m", { plain: "How wide the box is." }),
  spec("DiscsRequest", "box_height", "Box height L_y", "m", { plain: "How tall the box is." }),
  spec("DiscsRequest", "restitution", "Restitution e (discs)", "", {
    letter: "e",
    plain: "How bouncy the discs are: 1 loses no energy.",
  }),
  spec("DiscsRequest", "wall_restitution", "Restitution e_w (walls)", "", {
    plain: "How bouncy the walls are: 1 bounces perfectly.",
  }),
  spec("DiscsRequest", "duration", "Duration T", "s", { letter: "T", plain: "How long to watch." }),
  spec("DiscsRequest", "max_events", "Event cap", "", {
    plain: "It stops after this many collisions.",
  }),
  spec("DiscsRequest", "n_samples", "Samples", "", { plain: "How many moments the graphs show." }),
] as const satisfies readonly NumericFieldSpec[];

type Prop = { description?: string; minimum?: number; maximum?: number };
const schemas = openapi.components.schemas as unknown as Record<
  string,
  { properties: Record<string, Prop & Record<string, unknown>> }
>;

export type DiscKey = keyof CollisionDisc & string;
export const DISC_KEYS: readonly DiscKey[] = ["mass", "radius", "x0", "y0", "vx0", "vy0"];
const DISC_LABELS: Record<DiscKey, [string, string]> = {
  mass: ["Mass", "kg"],
  radius: ["Radius", "m"],
  x0: ["Centre x₀", "m"],
  y0: ["Centre y₀", "m"],
  vx0: ["Velocity vₓ", "m/s"],
  vy0: ["Velocity v_y", "m/s"],
};

/** What each one is, for someone new to it. */
const DISC_WORDS: Record<DiscKey, Pick<NumericFieldSpec, "letter" | "plain">> = {
  mass: { letter: "m", plain: "How heavy the disc is." },
  radius: { letter: "r", plain: "From its centre to its edge." },
  x0: { plain: "How far from the left wall it starts." },
  y0: { plain: "How far above the floor it starts." },
  vx0: { plain: "Its speed to the right. A minus sign means to the left." },
  vy0: { plain: "Its speed upwards. A minus sign means down." },
};

/** The values worth sliding; the rest are typed. */
const SLIDERS: Partial<Record<DiscKey, SliderRange>> = {
  mass: { min: 0.1, max: 10, step: 0.1 },
  vx0: { min: -10, max: 10, step: 0.1 },
  vy0: { min: -10, max: 10, step: 0.1 },
};

export const DISC_FIELDS: Record<DiscKey, NumericFieldSpec> = Object.fromEntries(
  DISC_KEYS.map((k) => {
    const p = schemas.Disc?.properties[k] ?? {};
    const [label, unit] = DISC_LABELS[k];
    return [
      k,
      {
        name: k,
        label,
        unit,
        ...DISC_WORDS[k],
        slider: SLIDERS[k] ?? null,
        description: p.description ?? "",
        default: 0,
        min: p.minimum,
        max: p.maximum,
      },
    ];
  }),
) as Record<DiscKey, NumericFieldSpec>;

export const MAX_DISCS = 8;

/** The request's default discs (the server's own default list). */
export const DEFAULT_DISCS: CollisionDisc[] = [
  { mass: 1, radius: 0.5, x0: 1, y0: 2.5, vx0: 2, vy0: 0 },
  { mass: 1, radius: 0.5, x0: 4, y0: 2, vx0: 0, vy0: 0 },
];

/** The form's text values for every field of a request. */
export function toDiscsFormValues(r: Partial<DiscsRequest>): {
  values: Record<string, string>;
  discs: Record<DiscKey, string>[];
  rest: boolean;
} {
  const values: Record<string, string> = Object.fromEntries(
    DISCS_FIELDS.map((f) => {
      const v = (r as Record<string, unknown>)[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
  const discs = (r.discs ?? DEFAULT_DISCS).map(
    (d) => Object.fromEntries(DISC_KEYS.map((k) => [k, String(d[k])])) as Record<DiscKey, string>,
  );
  return { values, discs, rest: r.jam_rule !== "none" };
}

/** The request from the form's text values (the server checks the box and the gaps). */
export function toDiscsRequest(
  values: Record<string, string>,
  discs: Record<DiscKey, string>[],
  rest: boolean,
): DiscsRequest {
  const num = (s: string | undefined) => Number(s);
  return {
    discs: discs.map((d) => ({
      mass: num(d.mass),
      radius: num(d.radius),
      x0: num(d.x0),
      y0: num(d.y0),
      vx0: num(d.vx0),
      vy0: num(d.vy0),
    })),
    box_width: num(values.box_width),
    box_height: num(values.box_height),
    restitution: num(values.restitution),
    wall_restitution: num(values.wall_restitution),
    duration: num(values.duration),
    max_events: num(values.max_events),
    n_samples: num(values.n_samples),
    jam_rule: rest ? "resting_contact" : "none",
  };
}
