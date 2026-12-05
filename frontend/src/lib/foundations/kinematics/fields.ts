import type { FoundationsKinematicsRequest, FoundationsKinematicsSetup } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The two cases of IB module P1: motion on a line, or a projectile. */
export type KinematicsKind = FoundationsKinematicsSetup["kind"];

export const KINEMATICS_KINDS: readonly { kind: KinematicsKind; label: string }[] = [
  { kind: "line", label: "Motion on a line" },
  { kind: "projectile", label: "Projectile" },
];

/** Each case's fields: bounds and defaults come from the contract. */
export const KINEMATICS_FIELDS: Record<KinematicsKind, readonly NumericFieldSpec[]> = {
  line: [
    spec("LineMotion", "u", "Initial velocity u", "m/s"),
    spec("LineMotion", "a", "Acceleration a", "m/s²"),
    spec("LineMotion", "duration", "Time shown T", "s"),
  ],
  projectile: [
    spec("ProjectileMotion", "speed", "Launch speed u", "m/s"),
    spec("ProjectileMotion", "angle_deg", "Launch angle θ", "°"),
    spec("ProjectileMotion", "height", "Launch height h", "m"),
    spec("ProjectileMotion", "g", "g", "m/s²"),
    spec("ProjectileMotion", "mass", "Mass m (drag path only)", "kg"),
    spec("ProjectileMotion", "drag_coefficient", "Drag b, 0 = off (beyond IB)", "kg/s"),
  ],
};

export function toKinematicsValues(
  kind: KinematicsKind,
  setup: Partial<Record<string, unknown>>,
): Record<string, string> {
  return Object.fromEntries(
    KINEMATICS_FIELDS[kind].map((f) => {
      const v = setup[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
}

export function toKinematicsRequest(
  kind: KinematicsKind,
  values: Record<string, string>,
): FoundationsKinematicsRequest {
  const setup = Object.fromEntries([
    ["kind", kind],
    ...KINEMATICS_FIELDS[kind].map((f) => [f.name, Number(values[f.name])]),
  ]) as FoundationsKinematicsSetup;
  return { setup };
}
