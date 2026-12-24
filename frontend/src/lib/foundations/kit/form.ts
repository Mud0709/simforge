import type { FieldGroup, FormValues, KitField, KitModule, KitResponse } from "./types";

/** A field where a kit page's form places it, with the condition for showing it, if any. */
export type Placed = FieldGroup["fields"][number];

export const fieldOf = (p: Placed): KitField => ("field" in p ? p.field : p);
/** Whether the choices made above this field leave it with something to do. */
export const shown = (p: Placed, v: FormValues) => !("field" in p) || p.when(v);
export const fieldsOf = (m: KitModule<KitResponse>) => m.groups.flatMap((g) => g.fields);

export const textOf = (v: unknown) => (Array.isArray(v) ? v.join(", ") : String(v));

/** Form text for every field: a stored value, or the contract's default. */
export function toForm(
  m: KitModule<KitResponse>,
  stored: Record<string, unknown> = {},
): FormValues {
  return Object.fromEntries(
    fieldsOf(m).map((p) => {
      const f = fieldOf(p);
      return [f.name, textOf(stored[f.name] ?? f.default)];
    }),
  );
}
