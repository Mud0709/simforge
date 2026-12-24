import type { SliderRange } from "@/lib/workspace/slider";
import type { CollisionBlock, LineRequest } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/**
 * The collision form's fields (roadmap 4.1), with bounds and defaults from the contract. A
 * block's fields have bounds but no default (the request's default list supplies them), so
 * they are built here from the schema's bounds and the first default block.
 */
export const LINE_FIELDS = [
  spec("LineRequest", "restitution", "Restitution e (blocks)", "", {
    letter: "e",
    plain: "How bouncy they are: 1 bounces perfectly, 0 sticks together.",
  }),
  spec("LineRequest", "wall_restitution", "Restitution e_w (walls)", "", {
    plain: "How bouncy the walls are: 1 bounces perfectly.",
  }),
  spec("LineRequest", "duration", "Duration T", "s", { letter: "T", plain: "How long to watch." }),
  spec("LineRequest", "max_events", "Event cap", "", {
    plain: "It stops after this many collisions.",
  }),
  spec("LineRequest", "n_samples", "Samples", "", { plain: "How many moments the graphs show." }),
] as const satisfies readonly NumericFieldSpec[];

type Prop = { description?: string; minimum?: number; maximum?: number };
const schemas = openapi.components.schemas as unknown as Record<
  string,
  { properties: Record<string, Prop & Record<string, unknown>> }
>;

export type BlockKey = keyof CollisionBlock & string;
export const BLOCK_KEYS: readonly BlockKey[] = ["mass", "width", "x0", "v0"];
const BLOCK_LABELS: Record<BlockKey, [string, string]> = {
  mass: ["Mass", "kg"],
  width: ["Width", "m"],
  x0: ["Left edge x₀", "m"],
  v0: ["Velocity v₀", "m/s"],
};

/** What each one is, for someone new to it. */
const BLOCK_WORDS: Record<BlockKey, Pick<NumericFieldSpec, "letter" | "plain">> = {
  mass: { letter: "m", plain: "How heavy the block is." },
  width: { plain: "How long it is." },
  x0: { letter: "x₀", plain: "Where its left side starts." },
  v0: { letter: "v₀", plain: "How fast it starts. A minus sign means to the left." },
};

/** The values worth sliding; the rest are typed. */
const SLIDERS: Partial<Record<BlockKey, SliderRange>> = {
  mass: { min: 0.1, max: 10, step: 0.1 },
  v0: { min: -10, max: 10, step: 0.1 },
};

export const BLOCK_FIELDS: Record<BlockKey, NumericFieldSpec> = Object.fromEntries(
  BLOCK_KEYS.map((k) => {
    const p = schemas.Block?.properties[k] ?? {};
    const [label, unit] = BLOCK_LABELS[k];
    return [
      k,
      {
        name: k,
        label,
        unit,
        ...BLOCK_WORDS[k],
        slider: SLIDERS[k] ?? null,
        description: p.description ?? "",
        default: 0,
        min: p.minimum,
        max: p.maximum,
      },
    ];
  }),
) as Record<BlockKey, NumericFieldSpec>;

/** The walls take any value within these bounds, or nothing (no wall). */
const wallProp = (schemas.LineRequest?.properties.left_wall ?? {}) as {
  anyOf?: Prop[];
};
const wallBounds = wallProp.anyOf?.find((x) => x.minimum !== undefined) ?? {};
export const WALL_FIELD = (name: "left_wall" | "right_wall", label: string): NumericFieldSpec => ({
  name,
  label,
  unit: "m",
  description: "Leave empty for no wall.",
  default: 0,
  min: wallBounds.minimum,
  max: wallBounds.maximum,
});

export const MAX_BLOCKS = 4;

/** The request's default blocks, as the contract's default list (the server's own). */
export const DEFAULT_BLOCKS: CollisionBlock[] = [
  { mass: 1, width: 1, x0: 0, v0: 1 },
  { mass: 3, width: 1, x0: 3, v0: -1 },
];

/** The form's text values for every field of a request (absent walls become ""). */
export function toFormValues(r: Partial<LineRequest>): {
  values: Record<string, string>;
  blocks: Record<BlockKey, string>[];
} {
  const values: Record<string, string> = Object.fromEntries(
    LINE_FIELDS.map((f) => {
      const v = (r as Record<string, unknown>)[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
  values.left_wall = r.left_wall == null ? "" : String(r.left_wall);
  values.right_wall = r.right_wall == null ? "" : String(r.right_wall);
  const blocks = (r.blocks ?? DEFAULT_BLOCKS).map(
    (b) => Object.fromEntries(BLOCK_KEYS.map((k) => [k, String(b[k])])) as Record<BlockKey, string>,
  );
  return { values, blocks };
}

/** The request from the form's text values (the server checks the gaps and the walls). */
export function toLineRequest(
  values: Record<string, string>,
  blocks: Record<BlockKey, string>[],
): LineRequest {
  const num = (s: string | undefined) => Number(s);
  const wall = (s: string | undefined) => (s === undefined || s.trim() === "" ? null : Number(s));
  return {
    blocks: blocks.map((b) => ({
      mass: num(b.mass),
      width: num(b.width),
      x0: num(b.x0),
      v0: num(b.v0),
    })),
    left_wall: wall(values.left_wall),
    right_wall: wall(values.right_wall),
    restitution: num(values.restitution),
    wall_restitution: num(values.wall_restitution),
    duration: num(values.duration),
    max_events: num(values.max_events),
    n_samples: num(values.n_samples),
  };
}
