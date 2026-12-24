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
    spec("Collision1D", "m1", "Mass m₁ (left)", "kg", {
      letter: "m₁",
      tone: "orange",
      plain: "How heavy the first body is.",
    }),
    spec("Collision1D", "m2", "Mass m₂ (right)", "kg", {
      letter: "m₂",
      tone: "blue",
      plain: "How heavy the second body is.",
    }),
    spec("Collision1D", "u1", "Velocity u₁ before", "m/s", {
      letter: "u₁",
      tone: "orange",
      plain: "How fast it moves before the crash. Minus is to the left.",
    }),
    spec("Collision1D", "u2", "Velocity u₂ before", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
      letter: "u₂",
      tone: "blue",
      plain: "The same for the right one. 0 is standing still.",
    }),
    spec("Collision1D", "e", "Coefficient of restitution e (extension)", "", {
      letter: "e",
      plain: "How bouncy the crash is. 1 loses no energy, 0 sticks together.",
    }),
  ],
  explosion_1d: [
    spec("Explosion1D", "m1", "Mass m₁ (left fragment)", "kg", {
      letter: "m₁",
      tone: "orange",
      plain: "How heavy the first body is.",
    }),
    spec("Explosion1D", "m2", "Mass m₂ (right fragment)", "kg", {
      letter: "m₂",
      tone: "blue",
      plain: "How heavy the second body is.",
    }),
    spec("Explosion1D", "u", "Common velocity u before", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
      letter: "u",
      plain: "How fast they move together before the push.",
    }),
    spec("Explosion1D", "v1", "Velocity v₁ of fragment 1 after", "m/s", {
      letter: "v₁",
      tone: "orange",
      plain: "How fast the left one leaves. Minus is to the left.",
    }),
  ],
  collision_2d: [
    spec("Collision2D", "m1", "Mass m₁", "kg", {
      letter: "m₁",
      tone: "orange",
      plain: "How heavy the first body is.",
    }),
    spec("Collision2D", "m2", "Mass m₂", "kg", {
      letter: "m₂",
      tone: "blue",
      plain: "How heavy the second body is.",
    }),
    spec("Collision2D", "u1x", "u₁ x-component", "m/s", {
      letter: "u₁",
      tone: "orange",
      plain: "Before the crash, along x (to the right).",
    }),
    spec("Collision2D", "u1y", "u₁ y-component", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
      letter: "u₁",
      tone: "orange",
      plain: "Before the crash, along y (upwards).",
    }),
    spec("Collision2D", "u2x", "u₂ x-component", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
      letter: "u₂",
      tone: "blue",
      plain: "The second body before the crash, along x.",
    }),
    spec("Collision2D", "u2y", "u₂ y-component", "m/s", {
      slider: { min: -10, max: 10, step: 0.2 },
      letter: "u₂",
      tone: "blue",
      plain: "The second body before the crash, along y.",
    }),
    spec("Collision2D", "v1x", "v₁ x-component after", "m/s", {
      letter: "v₁",
      tone: "orange",
      plain: "The first body after the crash, along x.",
    }),
    spec("Collision2D", "v1y", "v₁ y-component after", "m/s", {
      letter: "v₁",
      tone: "orange",
      plain: "The first body after the crash, along y.",
    }),
  ],
};

export const CONTACT_FIELD = spec(
  "FoundationsCollisionsRequest",
  "contact_time",
  "Contact time Δt",
  "s",
  { letter: "Δt", plain: "How long the two touch." },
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
