import type { FoundationsGravityRequest, FoundationsGravitySetup } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The two cases of IB module P9: an orbit, or the field on the line joining two bodies. */
export type GravityKind = FoundationsGravitySetup["kind"];

export const GRAVITY_KINDS: readonly { kind: GravityKind; label: string }[] = [
  { kind: "circular_orbit", label: "Circular orbit" },
  { kind: "field_on_line", label: "Field between two bodies" },
];

/** Each case's fields: bounds and defaults come from the contract. */
export const GRAVITY_FIELDS: Record<GravityKind, readonly NumericFieldSpec[]> = {
  circular_orbit: [
    spec("CircularOrbit", "big_m", "Central mass M", "kg"),
    spec("CircularOrbit", "radius", "Its radius R", "m"),
    spec("CircularOrbit", "m", "Orbiting mass m", "kg"),
    spec("CircularOrbit", "r", "Orbit radius r", "m"),
    spec("CircularOrbit", "r_new", "Second orbit radius (HL: energy to change orbit)", "m"),
  ],
  field_on_line: [
    spec("FieldOnLine", "m1", "Mass M₁", "kg"),
    spec("FieldOnLine", "r1", "Radius R₁", "m"),
    spec("FieldOnLine", "m2", "Mass M₂", "kg"),
    spec("FieldOnLine", "r2", "Radius R₂", "m"),
    spec("FieldOnLine", "d", "Distance between centres d", "m"),
  ],
};

export function toGravityValues(
  kind: GravityKind,
  setup: Partial<Record<string, unknown>>,
): Record<string, string> {
  return Object.fromEntries(
    GRAVITY_FIELDS[kind].map((f) => {
      const v = setup[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
}

export function toGravityRequest(
  kind: GravityKind,
  values: Record<string, string>,
): FoundationsGravityRequest {
  const setup = Object.fromEntries([
    ["kind", kind],
    ...GRAVITY_FIELDS[kind].map((f) => [f.name, Number(values[f.name])]),
  ]) as FoundationsGravitySetup;
  return { setup };
}
