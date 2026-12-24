import type { FoundationsDecayRequest } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The decay lab's fields (Track A, P10), as the form shows them. */
export const DECAY_FIELDS = [
  spec("FoundationsDecayRequest", "n0", "Nuclei at the start N₀", "nuclei", {
    letter: "N₀",
    plain: "How many unstable nuclei you start with.",
  }),
  spec("FoundationsDecayRequest", "half_life", "Half-life T½", "time units (e.g. s)", {
    letter: "T½",
    plain: "The time in which half of them break up.",
  }),
  spec("FoundationsDecayRequest", "half_lives", "Run for", "half-lives", {
    plain: "How long you watch. After 1 half-life, half are left.",
  }),
  spec("FoundationsDecayRequest", "steps_per_half_life", "Steps per half-life s", "steps", {
    plain: "How finely the time is cut up.",
  }),
  spec("FoundationsDecayRequest", "runs", "Number of runs R", "runs", {
    plain: "How often to repeat it, with new luck each time.",
  }),
  spec("FoundationsDecayRequest", "seed", "Random seed", "", {
    plain: "Which luck you get. The same number gives the same runs.",
  }),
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
