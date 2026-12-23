import type { FoundationsCollisionsRequest, FoundationsCollisionsSetup } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The three cases of IB module P3 (plan TRACK_A_A2 D4): one request, told apart by `kind`. */
export type CollisionKind = FoundationsCollisionsSetup["kind"];

export const KINDS: readonly { kind: CollisionKind; label: string; level: string }[] = [
  { kind: "collision_1d", label: "Collision on a line", level: "SL" },
  { kind: "explosion_1d", label: "Explosion on a line", level: "SL" },
  { kind: "collision_2d", label: "Collision in a plane", level: "HL" },
];

/** Each case's fields: bounds and defaults come from the contract. */
export const SETUP_FIELDS: Record<CollisionKind, readonly NumericFieldSpec[]> = {
  collision_1d: [
    spec("Collision1D", "m1", "Mass m₁ (left)", "kg"),
    spec("Collision1D", "m2", "Mass m₂ (right)", "kg"),
    spec("Collision1D", "u1", "Velocity u₁ before", "m/s"),
    spec("Collision1D", "u2", "Velocity u₂ before", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
    }),
    spec("Collision1D", "e", "Coefficient of restitution e (extension)", ""),
  ],
  explosion_1d: [
    spec("Explosion1D", "m1", "Mass m₁ (left fragment)", "kg"),
    spec("Explosion1D", "m2", "Mass m₂ (right fragment)", "kg"),
    spec("Explosion1D", "u", "Common velocity u before", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
    }),
    spec("Explosion1D", "v1", "Velocity v₁ of fragment 1 after", "m/s"),
  ],
  collision_2d: [
    spec("Collision2D", "m1", "Mass m₁", "kg"),
    spec("Collision2D", "m2", "Mass m₂", "kg"),
    spec("Collision2D", "u1x", "u₁ x-component", "m/s"),
    spec("Collision2D", "u1y", "u₁ y-component", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
    }),
    spec("Collision2D", "u2x", "u₂ x-component", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
    }),
    spec("Collision2D", "u2y", "u₂ y-component", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
    }),
    spec("Collision2D", "v1x", "v₁ x-component after", "m/s"),
    spec("Collision2D", "v1y", "v₁ y-component after", "m/s"),
  ],
};

export const CONTACT_FIELD = spec(
  "FoundationsCollisionsRequest",
  "contact_time",
  "Contact time Δt",
  "s",
);

/** The form's text values for a setup (the contract's default for a missing field). */
export function toSetupValues(
  kind: CollisionKind,
  setup: Partial<Record<string, unknown>>,
): Record<string, string> {
  return Object.fromEntries(
    SETUP_FIELDS[kind].map((f) => {
      const v = setup[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
}

/** The request from the chosen case and the form's text values (the server checks the rest). */
export function toCollisionsRequest(
  kind: CollisionKind,
  values: Record<string, string>,
  contactTime: string,
): FoundationsCollisionsRequest {
  const setup = Object.fromEntries([
    ["kind", kind],
    ...SETUP_FIELDS[kind].map((f) => [f.name, Number(values[f.name])]),
  ]) as FoundationsCollisionsSetup;
  return { setup, contact_time: Number(contactTime) };
}
