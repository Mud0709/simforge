import type { FoundationsShmRequest, FoundationsShmSetup } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The two cases of IB module P5: a mass on a spring, or a small-angle pendulum. */
export type ShmKind = FoundationsShmSetup["kind"];

export const SHM_KINDS: readonly { kind: ShmKind; label: string }[] = [
  { kind: "spring", label: "Mass on a spring" },
  { kind: "pendulum", label: "Simple pendulum" },
];

const PHASE = "Phase angle φ (HL)";

/** Each case's fields: bounds and defaults come from the contract. */
export const SHM_FIELDS: Record<ShmKind, readonly NumericFieldSpec[]> = {
  spring: [
    spec("SpringSHM", "m", "Mass m", "kg", { letter: "m", plain: "How much matter is swinging." }),
    spec("SpringSHM", "k", "Spring constant k", "N/m", {
      letter: "k",
      plain: "How stiff the spring is. A stiffer spring pulls harder.",
    }),
    spec("SpringSHM", "x0", "Amplitude x₀", "m", {
      letter: "x₀",
      plain: "How far from the middle it swings.",
    }),
    spec("SpringSHM", "phi", PHASE, "rad", {
      letter: "Φ",
      plain: "Where in the swing it starts. 0 is the middle.",
    }),
  ],
  pendulum: [
    spec("PendulumSHM", "m", "Mass m", "kg", {
      letter: "m",
      plain: "How much matter is swinging.",
    }),
    spec("PendulumSHM", "length", "Length l", "m", {
      letter: "l",
      plain: "How long the string is.",
    }),
    spec("PendulumSHM", "g", "Field strength g", "N/kg", {
      letter: "g",
      plain: "How strongly gravity pulls on each kilogram.",
    }),
    spec("PendulumSHM", "theta0_deg", "Angular amplitude θ₀", "°", {
      letter: "θ₀",
      plain: "How far to the side it swings.",
    }),
    spec("PendulumSHM", "phi", PHASE, "rad", {
      letter: "Φ",
      plain: "Where in the swing it starts. 0 is the middle.",
    }),
  ],
};

export function toShmValues(
  kind: ShmKind,
  setup: Partial<Record<string, unknown>>,
): Record<string, string> {
  return Object.fromEntries(
    SHM_FIELDS[kind].map((f) => {
      const v = setup[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
}

export function toShmRequest(kind: ShmKind, values: Record<string, string>): FoundationsShmRequest {
  const setup = Object.fromEntries([
    ["kind", kind],
    ...SHM_FIELDS[kind].map((f) => [f.name, Number(values[f.name])]),
  ]) as FoundationsShmSetup;
  return { setup };
}
