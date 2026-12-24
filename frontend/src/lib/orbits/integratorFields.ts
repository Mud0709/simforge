import type { OrbitIntegratorMethod, OrbitIntegratorRequest } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { type NumericFieldSpec, spec } from "@/lib/fields";
import { DISTANCES, MASSES, SPEEDS } from "@/lib/units";

/** Metres in one AU. */
const AU = DISTANCES[2]!.per;

/**
 * The long-run integrator form's fields (roadmap 4.4): bounds and defaults come from the
 * contract. The orbit is the 4.3 relative state of body 2 seen from body 1 at t = 0.
 */
export const INTEGRATOR_FIELDS = [
  spec("OrbitIntegratorRequest", "m1", "Mass m₁", "kg", {
    units: MASSES,
    letter: "m₁",
    plain: "The heavy one, such as the Sun.",
  }),
  spec("OrbitIntegratorRequest", "m2", "Mass m₂", "kg", {
    units: MASSES,
    letter: "m₂",
    plain: "The one that goes round it, such as the Earth.",
  }),
  spec("OrbitIntegratorRequest", "x0", "Relative position x₀", "m", {
    units: DISTANCES,
    slider: { min: 0.1 * AU, max: 2 * AU, step: 0.01 * AU },
    letter: "x₀",
    plain: "How far apart they start.",
  }),
  spec("OrbitIntegratorRequest", "y0", "Relative position y₀", "m", {
    units: DISTANCES,
    plain: "0 starts them side by side.",
  }),
  spec("OrbitIntegratorRequest", "vx0", "Relative velocity, x", "m/s", {
    units: SPEEDS,
    slider: { min: -20000, max: 20000, step: 200 },
    plain: "Speed towards or away from body 1 at the start.",
  }),
  spec("OrbitIntegratorRequest", "vy0", "Relative velocity, y", "m/s", {
    units: SPEEDS,
    slider: { min: 10000, max: 42000, step: 200 },
    letter: "v",
    plain: "How fast body 2 starts, going sideways.",
  }),
  spec("OrbitIntegratorRequest", "orbits", "Orbits", "periods", {
    plain: "How many times round to follow it.",
  }),
] as const satisfies readonly NumericFieldSpec[];

/** The server's default list (its default_factory is not in the contract). */
export const DEFAULT_STEPS_TEXT = "100, 1000";
export const METHOD_ORDER: readonly OrbitIntegratorMethod[] = [
  "euler",
  "rk4",
  "symplectic_euler",
  "velocity_verlet",
];

const STEPS = openapi.components.schemas.OrbitIntegratorRequest.properties.steps_per_orbit;
const LIMITS = { min: 8, max: 20000, maxItems: STEPS.maxItems, minItems: STEPS.minItems };

export function toIntegratorFormValues(r: Partial<OrbitIntegratorRequest>): Record<string, string> {
  return Object.fromEntries(
    INTEGRATOR_FIELDS.map((f) => {
      const v = (r as Record<string, unknown>)[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
}

export type ParsedStepsPerOrbit = { ok: true; values: number[] } | { ok: false; error: string };

export function parseStepsPerOrbit(raw: string): ParsedStepsPerOrbit {
  const tokens = raw.split(/[\s,;]+/).filter((t) => t !== "");
  if (tokens.length < LIMITS.minItems) return { ok: false, error: "Enter at least 1 step count" };
  if (tokens.length > LIMITS.maxItems)
    return { ok: false, error: `At most ${LIMITS.maxItems} step counts` };
  const values: number[] = [];
  for (const token of tokens) {
    const v = Number(token);
    if (!Number.isFinite(v) || !Number.isInteger(v))
      return { ok: false, error: `"${token}" is not a whole number` };
    if (v < LIMITS.min) return { ok: false, error: `Steps per orbit must be ≥ 8 (got ${token})` };
    if (v > LIMITS.max) return { ok: false, error: "Steps per orbit must be ≤ 20000" };
    values.push(v);
  }
  if (new Set(values).size !== values.length)
    return { ok: false, error: "Remove the duplicate step counts" };
  return { ok: true, values };
}

export function toIntegratorRequest(
  values: Record<string, string>,
  steps: number[],
  methods: readonly OrbitIntegratorMethod[],
): OrbitIntegratorRequest {
  const num = (name: string) => Number(values[name]);
  return {
    m1: num("m1"),
    m2: num("m2"),
    x0: num("x0"),
    y0: num("y0"),
    vx0: num("vx0"),
    vy0: num("vy0"),
    orbits: num("orbits"),
    steps_per_orbit: steps,
    methods: METHOD_ORDER.filter((m) => methods.includes(m)),
  };
}
