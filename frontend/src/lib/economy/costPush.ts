import type { NumericFieldSpec } from "@/lib/fields";

/**
 * A cost-push shock adds to inflation in every period it lasts, so the models accept a persistence
 * of at most this (MAX_COST_PUSH_PERSISTENCE on the server, which refuses more).
 */
const MAX_PERSISTENCE = 0.9;

/** The persistence a shock gets when it becomes a cost-push one and had more than is allowed. */
const START = "0.5";

/** A shock's fields for its kind: the same ones, with the tighter persistence limit if it has one. */
export const shockFields = (
  fields: readonly NumericFieldSpec[],
  kind: string,
): readonly NumericFieldSpec[] =>
  kind !== "cost_push"
    ? fields
    : fields.map((f) =>
        f.name === "persistence"
          ? { ...f, max: MAX_PERSISTENCE, unit: `0 = one-off, at most ${MAX_PERSISTENCE} here` }
          : f,
      );

/** The persistence to keep when a shock's kind changes: as typed, unless the new kind refuses it. */
export const persistenceFor = (kind: string, typed: string): string =>
  kind === "cost_push" && Number(typed) > MAX_PERSISTENCE ? START : typed;
