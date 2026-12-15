import type { FoundationsDecayRequest } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The decay lab's fields (Track A, P10), as the form shows them. */
export const DECAY_FIELDS = [
  spec("FoundationsDecayRequest", "n0", "Nuclei at the start N₀", "nuclei"),
  spec("FoundationsDecayRequest", "half_life", "Half-life T½", "time units (e.g. s)"),
  spec("FoundationsDecayRequest", "half_lives", "Run for", "half-lives"),
  spec("FoundationsDecayRequest", "steps_per_half_life", "Steps per half-life s", "steps"),
  spec("FoundationsDecayRequest", "runs", "Number of runs R", "runs"),
  spec("FoundationsDecayRequest", "seed", "Random seed", ""),
] as const satisfies readonly NumericFieldSpec[];

/** The form's text values (the contract's default where a field is absent). */
export function toDecayValues(r: Partial<FoundationsDecayRequest>): Record<string, string> {
  return Object.fromEntries(
    DECAY_FIELDS.map((f) => {
      const v = (r as Record<string, unknown>)[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
}

/** The request from the form (the server checks the work limit R·H·s). */
export function toDecayRequest(values: Record<string, string>): FoundationsDecayRequest {
  return Object.fromEntries(
    DECAY_FIELDS.map((f) => [f.name, Number(values[f.name])]),
  ) as unknown as FoundationsDecayRequest;
}
