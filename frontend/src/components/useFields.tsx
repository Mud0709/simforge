"use client";

import { type ReactNode, useState } from "react";

import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { pick } from "@/lib/lessons/rows";
import { NumberField } from "./NumberField";

/** A set of fields as a lesson needs them: what they start as, what they hold, and how to fill them. */
export interface FieldsAsText {
  defaults: Record<string, string>;
  values: Record<string, string>;
  fill: (values: Record<string, string>) => void;
}
/** For a panel whose page has no such fields. */
export const NO_FIELDS: FieldsAsText = { defaults: {}, values: {}, fill: () => {} };

/** A set of number fields: their typed values, the inputs, and whether all are in range. */
export function useFields(fields: readonly NumericFieldSpec[]): {
  values: Record<string, string>;
  inputs: ReactNode;
  valid: boolean;
  /** The fields as a lesson needs them. */
  asText: FieldsAsText;
  /** Fills the fields from a reopened run; anything it does not hold stays as it is. */
  load: (stored: Record<string, number | undefined>) => void;
} {
  const defaults = Object.fromEntries(fields.map((f) => [f.name, String(f.default)]));
  const [values, setValues] = useState<Record<string, string>>(defaults);
  const error = (f: NumericFieldSpec) => validateField(f, values[f.name] ?? "");
  return {
    values,
    inputs: fields.map((f) => (
      <NumberField
        key={f.name}
        field={f}
        value={values[f.name] ?? ""}
        error={error(f)}
        onChange={(v) => setValues((prev) => ({ ...prev, [f.name]: v }))}
      />
    )),
    valid: fields.every((f) => error(f) === null),
    asText: { defaults, values, fill: (v) => setValues((prev) => pick(v, prev)) },
    load: (stored) =>
      setValues((prev) =>
        Object.fromEntries(
          Object.entries(prev).map(([k, v]) => [
            k,
            stored[k] === undefined ? v : String(stored[k]),
          ]),
        ),
      ),
  };
}
