"use client";

import { type ReactNode, useState } from "react";

import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { NumberField } from "./NumberField";

/** A set of number fields: their typed values, the inputs, and whether all are in range. */
export function useFields(fields: readonly NumericFieldSpec[]): {
  values: Record<string, string>;
  inputs: ReactNode;
  valid: boolean;
  /** Fills the fields from a reopened run; anything it does not hold stays as it is. */
  load: (stored: Record<string, number | undefined>) => void;
} {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, String(f.default)])),
  );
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
