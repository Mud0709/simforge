import type { SliderRange } from "@/lib/workspace/slider";
import type { GasRequest, GasSpecies } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { type NumericFieldSpec, spec } from "@/lib/fields";
import { ATOM_MASSES, ATOM_SIZES } from "@/lib/units";

/**
 * The gas form's fields (roadmap 4.5), with bounds and defaults from the contract. Lengths are
 * in metres and masses in kilograms (plan D3: SI units); the boxes show nanometres and atomic
 * mass units. A species' fields have bounds but no default (the request's default list supplies
 * them), so they are built here from the schema's bounds, as the discs view's are.
 */
export const GAS_FIELDS = [
  spec("GasRequest", "radius", "Disc radius R", "m", {
    units: ATOM_SIZES,
    letter: "R",
    plain: "How big each atom is.",
  }),
  spec("GasRequest", "box_width", "Box width L_x", "m", {
    units: ATOM_SIZES,
    plain: "How wide the box is.",
  }),
  spec("GasRequest", "box_height", "Box height L_y", "m", {
    units: ATOM_SIZES,
    plain: "How tall the box is.",
  }),
  spec("GasRequest", "temperature", "Starting temperature T₀", "K", {
    letter: "T",
    plain: "How hot the gas is. Hotter means the atoms move faster.",
  }),
  spec("GasRequest", "max_events", "Events", "", {
    plain: "How many collisions to follow. Fewer runs faster.",
  }),
  spec("GasRequest", "seed", "Random seed", "", {
    plain: "Another number gives another random start.",
  }),
] as const satisfies readonly NumericFieldSpec[];

type Prop = { description?: string; minimum?: number; maximum?: number; type?: string };
const schemas = openapi.components.schemas as unknown as Record<
  string,
  { properties: Record<string, Prop & Record<string, unknown>> }
>;

export type SpeciesKey = keyof GasSpecies & string;
export const SPECIES_KEYS: readonly SpeciesKey[] = ["count", "mass"];
const SPECIES_LABELS: Record<SpeciesKey, [string, string]> = {
  count: ["Number of discs", ""],
  mass: ["Mass of one disc", "kg"],
};

/** What each one is, for someone new to it. */
const SPECIES_WORDS: Record<SpeciesKey, Pick<NumericFieldSpec, "letter" | "plain">> = {
  count: { letter: "N", plain: "How many atoms, each drawn as a disc." },
  mass: { letter: "m", plain: "How heavy one atom is." },
};

/** The values worth sliding; the rest are typed. */
const SLIDERS: Partial<Record<SpeciesKey, SliderRange>> = { count: { min: 2, max: 200, step: 1 } };

export const SPECIES_FIELDS: Record<SpeciesKey, NumericFieldSpec> = Object.fromEntries(
  SPECIES_KEYS.map((k) => {
    const p = schemas.GasSpecies?.properties[k] ?? {};
    const [label, unit] = SPECIES_LABELS[k];
    return [
      k,
      {
        name: k,
        label,
        unit,
        ...SPECIES_WORDS[k],
        slider: SLIDERS[k] ?? null,
        ...(k === "mass" ? { units: ATOM_MASSES } : {}),
        description: p.description ?? "",
        default: 0,
        min: p.minimum,
        max: p.maximum,
        ...(p.type === "integer" ? { integer: true } : {}),
      },
    ];
  }),
) as Record<SpeciesKey, NumericFieldSpec>;

/** At most two species (plan D4). */
export const MAX_SPECIES = 2;

/** Atomic mass constant (CODATA 2018) and the argon-like and helium-like masses, as the server. */
const U = 1.6605390666e-27;
export const M_ARGON = 39.948 * U;
export const M_HELIUM = 4.002602 * U;

/** The request's default species (the server's own default list). */
export const DEFAULT_SPECIES: GasSpecies[] = [{ count: 40, mass: M_ARGON }];

export type GasStart = GasRequest["start"];
export const START_OPTIONS: readonly { value: GasStart; label: string }[] = [
  { value: "maxwell_boltzmann", label: "Random speeds (the 2-D Maxwell-Boltzmann law)" },
  { value: "equal_speeds", label: "Every disc at the same speed, random directions" },
];

export interface GasFormValues {
  values: Record<string, string>;
  species: Record<SpeciesKey, string>[];
  start: GasStart;
}

/** The form's text values for every field of a request. */
export function toGasFormValues(r: Partial<GasRequest>): GasFormValues {
  const values: Record<string, string> = Object.fromEntries(
    GAS_FIELDS.map((f) => {
      const v = (r as Record<string, unknown>)[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
  const species = (r.species ?? DEFAULT_SPECIES).map(
    (s) =>
      Object.fromEntries(SPECIES_KEYS.map((k) => [k, String(s[k])])) as Record<SpeciesKey, string>,
  );
  const start: GasStart = r.start === "equal_speeds" ? "equal_speeds" : "maxwell_boltzmann";
  return { values, species, start };
}

/**
 * The most events the server follows for this gas in one run (`event_cost` and `WORK_LIMIT_GAS` in
 * `gas_model.py`): the more discs, the fewer. Null while a setting it depends on isn't a number.
 */
export function mostEvents({ species, values }: Pick<GasFormValues, "species" | "values">) {
  const n = species.reduce((sum, s) => sum + Number(s.count || NaN), 0);
  const [R, w, h] = ["radius", "box_width", "box_height"].map((k) => Number(values[k] || NaN));
  const packing = (n * Math.PI * R! * R!) / ((w! - 2 * R!) * (h! - 2 * R!));
  const ratio = 1.3 * Math.sqrt(n * packing);
  const most = Math.floor(12_900_000 / (20 + n * (1 + ratio / (1 + ratio))));
  return most > 0 ? most : null;
}

/** The request from the form's text values (the server checks the packing and the lattice). */
export function toGasRequest(f: GasFormValues): GasRequest {
  const num = (s: string | undefined) => Number(s);
  return {
    species: f.species.map((s) => ({ count: num(s.count), mass: num(s.mass) })),
    radius: num(f.values.radius),
    box_width: num(f.values.box_width),
    box_height: num(f.values.box_height),
    temperature: num(f.values.temperature),
    start: f.start,
    seed: num(f.values.seed),
    max_events: num(f.values.max_events),
  };
}
