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
    spec("SpringSHM", "m", "Mass m", "kg"),
    spec("SpringSHM", "k", "Spring constant k", "N/m"),
    spec("SpringSHM", "x0", "Amplitude x₀", "m"),
    spec("SpringSHM", "phi", PHASE, "rad"),
  ],
  pendulum: [
    spec("PendulumSHM", "m", "Mass m", "kg"),
    spec("PendulumSHM", "length", "Length l", "m"),
    spec("PendulumSHM", "g", "Field strength g", "N/kg"),
    spec("PendulumSHM", "theta0_deg", "Angular amplitude θ₀", "°"),
    spec("PendulumSHM", "phi", PHASE, "rad"),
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
