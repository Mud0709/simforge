import openapi from "@/lib/api/openapi.json" with { type: "json" };
import type { Units } from "@/lib/units";

/**
 * Form fields for every lab are built from the backend's OpenAPI schema rather than
 * re-typed here, so client-side checks cannot silently drift from the server's. Client-side
 * validation is a convenience for fast feedback; the server remains the authority.
 */
type JsonSchemaProperty = {
  type?: string;
  default?: unknown;
  description?: string;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
};

/** The colours a quantity can keep on its setting, in the picture and on the graphs. */
export type Tone = "orange" | "blue" | "green" | "purple";

export interface NumericFieldSpec {
  name: string;
  label: string;
  unit: string;
  description: string;
  default: number;
  min?: number;
  max?: number;
  exclusiveMin?: number;
  exclusiveMax?: number;
  /** True for JSON-schema "integer" fields (e.g. a number of years). */
  integer?: boolean;
  /** The slider's own range, when the automatic one is not useful (null: no slider). */
  slider?: { min: number; max: number; step: number } | null;
  /** Named values offered as buttons, such as the gravity of three worlds. */
  choices?: readonly { label: string; value: number }[];
  /** Units to show and type it in; the form's own text stays in `unit` (SI). */
  units?: Units;
  /** The letter the subject writes it with, shown large. */
  letter?: string;
  /** The colour of the letter, when the page draws the quantity in that colour. */
  tone?: Tone;
  /** One plain line for someone who has never met this quantity. */
  plain?: string;
}

/** Surface gravity to three figures (Earth: standard gravity), in m/s². */
export const GRAVITIES = [
  { label: "Earth", value: 9.80665 },
  { label: "Mars", value: 3.71 },
  { label: "Moon", value: 1.62 },
] as const;

const schemas = openapi.components.schemas as Record<
  string,
  { properties: Record<string, JsonSchemaProperty> }
>;

export function spec(
  schema: string,
  name: string,
  label: string,
  unit: string,
  control: Pick<
    NumericFieldSpec,
    "slider" | "choices" | "units" | "letter" | "tone" | "plain"
  > = {},
): NumericFieldSpec {
  const prop = schemas[schema]?.properties[name];
  if (!prop || typeof prop.default !== "number") {
    throw new Error(`OpenAPI schema ${schema}.${name} is missing or has no numeric default`);
  }
  return {
    name,
    label,
    unit,
    description: prop.description ?? "",
    default: prop.default,
    min: prop.minimum,
    max: prop.maximum,
    exclusiveMin: prop.exclusiveMinimum,
    exclusiveMax: prop.exclusiveMaximum,
    ...(prop.type === "integer" ? { integer: true } : {}),
    ...control,
  };
}

/**
 * A plain decimal number: optional sign, digits with an optional point, optional exponent.
 * `Number()` alone also accepts hex ("0x10" is 16), binary and octal, which no form means.
 */
export const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** Returns an error message, or null if `raw` is a valid value for `field`. */
export function validateField(field: NumericFieldSpec, raw: string): string | null {
  if (raw.trim() === "") return "Required";
  const value = Number(raw);
  if (!Number.isFinite(value)) return "Must be a finite number";
  if (!DECIMAL.test(raw.trim())) return "Must be a decimal number (such as 2.5 or 1e-3)";
  if (field.integer && !Number.isInteger(value)) return "Must be a whole number";
  if (field.min !== undefined && value < field.min) return `Must be ≥ ${field.min}`;
  if (field.max !== undefined && value > field.max) return `Must be ≤ ${field.max}`;
  if (field.exclusiveMin !== undefined && value <= field.exclusiveMin)
    return `Must be > ${field.exclusiveMin}`;
  if (field.exclusiveMax !== undefined && value >= field.exclusiveMax)
    return `Must be < ${field.exclusiveMax}`;
  return null;
}
