import type { FoundationsGraphingRequest, FoundationsUncertaintyRequest } from "@/lib/api/client";
import { DECIMAL, type NumericFieldSpec, spec } from "@/lib/fields";

export type Operation = FoundationsUncertaintyRequest["operation"] & string;
export type ErrorShape = FoundationsUncertaintyRequest["error_shape"] & string;

export const OPERATIONS: { op: Operation; label: string; symbol: string }[] = [
  { op: "add", label: "Add: a + b", symbol: "a + b" },
  { op: "subtract", label: "Subtract: a − b", symbol: "a − b" },
  { op: "multiply", label: "Multiply: a × b", symbol: "a × b" },
  { op: "divide", label: "Divide: a ÷ b", symbol: "a ÷ b" },
  { op: "power", label: "Power: aⁿ", symbol: "aⁿ" },
];

/** The propagation lab's numeric fields (Track A, P11), as the form shows them. */
export const UNCERTAINTY_FIELDS = {
  a: spec("FoundationsUncertaintyRequest", "a", "Measured value a", "", {
    letter: "a",
    plain: "Your first measurement.",
  }),
  delta_a: spec("FoundationsUncertaintyRequest", "delta_a", "Uncertainty Δa", "same unit as a", {
    letter: "Δa",
    plain: "How far off it could be, up or down.",
  }),
  b: spec("FoundationsUncertaintyRequest", "b", "Measured value b", "", {
    letter: "b",
    plain: "Your second measurement.",
  }),
  delta_b: spec("FoundationsUncertaintyRequest", "delta_b", "Uncertainty Δb", "same unit as b", {
    letter: "Δb",
    plain: "How far off it could be, up or down.",
  }),
  exponent: spec("FoundationsUncertaintyRequest", "exponent", "Power n", "", {
    letter: "n",
    plain: "2 squares it, 3 cubes it.",
  }),
  samples: spec("FoundationsUncertaintyRequest", "samples", "Random sample size M", "values", {
    plain: "How many random measurements to try.",
  }),
  seed: spec("FoundationsUncertaintyRequest", "seed", "Random seed", "", {
    plain: "Which luck you get. The same number gives the same values.",
  }),
} as const satisfies Record<string, NumericFieldSpec>;

export type UncertaintyFieldName = keyof typeof UNCERTAINTY_FIELDS;

export interface UncertaintyForm {
  operation: Operation;
  error_shape: ErrorShape;
  values: Record<UncertaintyFieldName, string>;
}

/** The form's state (the contract's default where a field is absent). */
export function toUncertaintyForm(r: Partial<FoundationsUncertaintyRequest>): UncertaintyForm {
  const values = Object.fromEntries(
    Object.entries(UNCERTAINTY_FIELDS).map(([name, f]) => {
      const v = (r as Record<string, unknown>)[name];
      return [name, String(typeof v === "number" ? v : f.default)];
    }),
  ) as Record<UncertaintyFieldName, string>;
  return {
    operation: (r.operation as Operation | undefined) ?? "multiply",
    error_shape: (r.error_shape as ErrorShape | undefined) ?? "uniform",
    values,
  };
}

/** The fields the chosen operation uses (power ignores b; only power uses n). */
export function visibleFields(op: Operation): UncertaintyFieldName[] {
  const ab: UncertaintyFieldName[] =
    op === "power" ? ["a", "delta_a", "exponent"] : ["a", "delta_a", "b", "delta_b"];
  return [...ab, "samples", "seed"];
}

/** The request from the form (the server checks the operation's own limits and says why). */
export function toUncertaintyRequest(form: UncertaintyForm): FoundationsUncertaintyRequest {
  // Only the fields the operation shows are read from the form; a hidden field (b for a power)
  // sends the contract's default, so a stale entry there cannot cause a refusal you cannot see.
  const shown = new Set(visibleFields(form.operation));
  const numbers = Object.fromEntries(
    Object.entries(UNCERTAINTY_FIELDS).map(([k, f]) => [
      k,
      shown.has(k as UncertaintyFieldName)
        ? Number(form.values[k as UncertaintyFieldName])
        : f.default,
    ]),
  );
  return {
    ...numbers,
    operation: form.operation,
    error_shape: form.error_shape,
  } as unknown as FoundationsUncertaintyRequest;
}

/**
 * Round a result the common way: the uncertainty to 1 significant figure (2 when its leading
 * digit is 1) and the value to the same decimal place. A convention, not an IB rule: the IB
 * asks for an appropriate number of significant figures. Null when it cannot be done neatly.
 */
export function roundResult(value: number, uncertainty: number): [string, string] | null {
  if (!Number.isFinite(value) || !Number.isFinite(uncertainty) || uncertainty <= 0) return null;
  const e = Math.floor(Math.log10(uncertainty));
  const lead = Math.floor(uncertainty / 10 ** e + 1e-9);
  const place = lead === 1 ? e - 1 : e;
  if (place < -20 || place > 20) return null;
  const step = 10 ** place;
  const u = Math.round(uncertainty / step) * step;
  const v = Math.sign(value) * Math.round(Math.abs(value) / step) * step; // halves away from 0
  if (Math.abs(v) >= 1e21 || u >= 1e21) return null; // toFixed would switch to e-notation
  const decimals = Math.max(0, -place);
  return [v.toFixed(decimals), u.toFixed(decimals)];
}

export type GraphPoint = FoundationsGraphingRequest["points"] extends (infer P)[] | undefined
  ? P
  : never;

/** Parse one point per line, "x, y, Δy" (commas, tabs or spaces). Errors name the line. */
export function parsePoints(text: string): { points: GraphPoint[]; errors: string[] } {
  const points: GraphPoint[] = [];
  const errors: string[] = [];
  text.split("\n").forEach((raw, i) => {
    const line = raw.trim();
    if (line === "") return;
    const parts = line.split(/[\s,;]+/).filter((p) => p !== "");
    if (parts.length !== 3 || !parts.every((p) => DECIMAL.test(p))) {
      errors.push(`Line ${i + 1}: write three numbers, x, y and Δy`);
      return;
    }
    const [x, y, d] = parts.map(Number) as [number, number, number];
    if (!(d > 0)) {
      errors.push(`Line ${i + 1}: Δy must be greater than 0`);
      return;
    }
    points.push({ x, y, delta_y: d });
  });
  if (errors.length === 0 && (points.length < 3 || points.length > 50))
    errors.push(`Use 3 to 50 points (now ${points.length})`);
  return { points, errors };
}

export function formatPoints(points: readonly GraphPoint[]): string {
  return points.map((p) => `${p.x}, ${p.y}, ${p.delta_y}`).join("\n");
}

export const DEFAULT_POINTS: GraphPoint[] = [
  { x: 1, y: 2.1, delta_y: 0.3 },
  { x: 2, y: 3.9, delta_y: 0.3 },
  { x: 3, y: 6.2, delta_y: 0.3 },
  { x: 4, y: 7.8, delta_y: 0.3 },
  { x: 5, y: 10.1, delta_y: 0.3 },
];
