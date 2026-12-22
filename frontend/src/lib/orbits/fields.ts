import type { TwoBodyRequest } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/**
 * The two-body form's fields (roadmap 4.3): bounds and defaults come from the contract. The
 * input is the relative state of body 2 seen from body 1 at t = 0.
 */
export const ORBITS_FIELDS = [
  spec("TwoBodyRequest", "m1", "Mass m₁", "kg"),
  spec("TwoBodyRequest", "m2", "Mass m₂", "kg"),
  spec("TwoBodyRequest", "x0", "Relative position x₀", "m", {
    slider: { min: 2e10, max: 3e11, step: 1e9 },
  }),
  spec("TwoBodyRequest", "y0", "Relative position y₀", "m"),
  spec("TwoBodyRequest", "vx0", "Relative velocity vₓ₀", "m/s", {
    slider: { min: -20000, max: 20000, step: 200 },
  }),
  spec("TwoBodyRequest", "vy0", "Relative velocity v_y0", "m/s", {
    slider: { min: 10000, max: 42000, step: 200 },
  }),
  spec("TwoBodyRequest", "duration", "Duration T", "s"),
  spec("TwoBodyRequest", "n_samples", "Samples", ""),
] as const satisfies readonly NumericFieldSpec[];

/** The form's text values for every field of a request (the contract's default if absent). */
export function toOrbitsFormValues(r: Partial<TwoBodyRequest>): Record<string, string> {
  return Object.fromEntries(
    ORBITS_FIELDS.map((f) => {
      const v = (r as Record<string, unknown>)[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
}

/** The request from the form's text values (the server checks the rest, such as a bound orbit). */
export function toOrbitsRequest(values: Record<string, string>): TwoBodyRequest {
  const num = (name: string) => Number(values[name]);
  return {
    m1: num("m1"),
    m2: num("m2"),
    x0: num("x0"),
    y0: num("y0"),
    vx0: num("vx0"),
    vy0: num("vy0"),
    duration: num("duration"),
    n_samples: num("n_samples"),
  };
}
