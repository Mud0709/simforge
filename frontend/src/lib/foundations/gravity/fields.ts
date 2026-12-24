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
    spec("CircularOrbit", "big_m", "Central mass M", "kg", {
      letter: "M",
      plain: "How heavy the planet or star is. 5.972e24 means 5.972 × 10²⁴.",
    }),
    spec("CircularOrbit", "radius", "Its radius R", "m", {
      letter: "R",
      plain: "How big it is, from its centre to its surface.",
    }),
    spec("CircularOrbit", "m", "Orbiting mass m", "kg", {
      letter: "m",
      plain: "How heavy the thing in orbit is.",
    }),
    spec("CircularOrbit", "r", "Orbit radius r", "m", {
      letter: "r",
      plain: "How far it is from the centre, not from the surface.",
    }),
    spec("CircularOrbit", "r_new", "Second orbit radius (HL: energy to change orbit)", "m", {
      letter: "r₂",
      plain: "Another orbit to move it to.",
    }),
  ],
  field_on_line: [
    spec("FieldOnLine", "m1", "Mass M₁", "kg", {
      letter: "M₁",
      plain: "How heavy the first body is: the Earth at the start. e24 means × 10²⁴.",
    }),
    spec("FieldOnLine", "r1", "Radius R₁", "m", {
      letter: "R₁",
      plain: "How big it is, from centre to surface.",
    }),
    spec("FieldOnLine", "m2", "Mass M₂", "kg", {
      letter: "M₂",
      plain: "How heavy the second body is: the Moon at the start.",
    }),
    spec("FieldOnLine", "r2", "Radius R₂", "m", {
      letter: "R₂",
      plain: "How big it is, from centre to surface.",
    }),
    spec("FieldOnLine", "d", "Distance between centres d", "m", {
      letter: "d",
      plain: "How far apart their centres are.",
    }),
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
