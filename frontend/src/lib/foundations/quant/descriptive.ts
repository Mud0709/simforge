import type { DescriptiveRequest } from "@/lib/api/client";
import { DECIMAL, type NumericFieldSpec, spec } from "@/lib/fields";

/** IB Foundations Q1: the transformation fields; bounds and defaults come from the contract. */
export const TRANSFORM_FIELDS = [
  spec("DescriptiveRequest", "scale", "Multiply by a", "", {
    letter: "a",
    plain: "Stretches the data. 1 leaves it as it is.",
  }),
  spec("DescriptiveRequest", "shift", "Then add b", "data's unit", {
    letter: "b",
    plain: "Moves every value by the same amount.",
  }),
] as const satisfies readonly NumericFieldSpec[];

/** What is wrong with a typed class width; empty means one is chosen for you. */
export function classWidthError(text: string): string | null {
  const t = text.trim();
  if (t === "") return null;
  return DECIMAL.test(t) && Number(t) > 0 && Number.isFinite(Number(t))
    ? null
    : "Enter a number above 0, or leave it empty";
}

/** The size limits the server enforces (backend schemas.py), repeated for early feedback. */
export const MIN_VALUES = 2;
export const MAX_VALUES = 1000;
export const MAX_ABS_VALUE = 1e12;
export const MIN_ABS_NONZERO = 1e-100;

/** Small data sets to start from; each shows one idea. */
export const DATA_PRESETS: { id: string; label: string; note: string; values: number[] }[] = [
  {
    id: "test_scores",
    label: "Test scores (one outlier)",
    note: "Ten values: an even count, so the median is the mean of the middle two, and 41 lies beyond the upper fence.",
    values: [12, 15, 15, 17, 18, 20, 21, 23, 24, 41],
  },
  {
    id: "odd_count",
    label: "Seven values (odd count)",
    note: "With an odd count the median is left out of both halves (IB): compare Q1 and Q3 with the interpolated ones.",
    values: [1, 3, 5, 7, 9, 11, 13],
  },
  {
    id: "reaction_times",
    label: "Reaction times in s",
    note: "Decimals: every statistic is exact before it is rounded for display.",
    values: [0.21, 0.24, 0.19, 0.31, 0.22, 0.25, 0.27, 0.2, 0.23, 0.58, 0.26],
  },
];

/** Splits typed data on commas, semicolons, spaces or new lines into numbers. */
export function parseValues(text: string): { values: number[]; error: string | null } {
  const parts = text.split(/[\s,;]+/).filter((p) => p !== "");
  const values: number[] = [];
  for (const [i, p] of parts.entries()) {
    const v = Number(p);
    if (!DECIMAL.test(p) || !Number.isFinite(v))
      return { values: [], error: `Value ${i + 1} ("${p}") is not a decimal number` };
    if (Math.abs(v) > MAX_ABS_VALUE)
      return { values: [], error: `Value ${i + 1} is beyond ±${MAX_ABS_VALUE.toExponential()}` };
    if (v !== 0 && Math.abs(v) < MIN_ABS_NONZERO)
      return { values: [], error: `Value ${i + 1} is nonzero but below ${MIN_ABS_NONZERO}` };
    values.push(v);
  }
  if (values.length < MIN_VALUES) return { values, error: `Enter at least ${MIN_VALUES} values` };
  if (values.length > MAX_VALUES) return { values, error: `At most ${MAX_VALUES} values` };
  return { values, error: null };
}

/**
 * A warning when the text looks like it uses decimal commas ("1,5 2,5"): a comma between two
 * digits while values are also separated by spaces, new lines or semicolons, and no comma is
 * followed by a space. Rows such as "1,2\n3,4" are ambiguous and are flagged. Commas always separate
 * values here, so "1,5 2,5" is read as four values; the warning says so instead of guessing.
 */
export function decimalCommaWarning(text: string): string | null {
  const t = text.trim();
  // "1,2, 3" uses commas as separators (a comma then a space), so it is not flagged.
  if (!/\d,\d/.test(t) || !/[\s;]/.test(t) || /,\s/.test(t)) return null;
  return "A comma between digits separates two values here. If you meant decimals such as 1,5, write 1.5.";
}

export function formatValues(values: readonly number[]): string {
  return values.join(", ");
}

export function toDescriptiveRequest(
  values: number[],
  fields: Record<string, string>,
): DescriptiveRequest {
  return {
    values,
    scale: Number(fields.scale),
    shift: Number(fields.shift),
    ...(fields.class_width?.trim() && { class_width: Number(fields.class_width) }),
  };
}
