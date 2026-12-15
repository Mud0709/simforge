import type { InterventionRequest } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The government intervention lab's fields (Track A, A3), as the form shows them. */
export const INTERVENTION_CURVE_FIELDS = [
  spec("InterventionRequest", "demand_intercept", "Demand intercept a", "units"),
  spec("InterventionRequest", "demand_slope", "Demand slope b", "units per $1"),
  spec("InterventionRequest", "supply_intercept", "Supply intercept c", "units"),
  spec("InterventionRequest", "supply_slope", "Supply slope d", "units per $1"),
] as const satisfies readonly NumericFieldSpec[];

export type InterventionKind = "tax" | "subsidy" | "price_ceiling" | "price_floor";
export type Side = "sellers" | "buyers";

export const INTERVENTION_KINDS: { kind: InterventionKind; label: string }[] = [
  { kind: "tax", label: "Tax per unit" },
  { kind: "subsidy", label: "Subsidy per unit" },
  { kind: "price_ceiling", label: "Maximum price (ceiling)" },
  { kind: "price_floor", label: "Minimum price (floor)" },
];

/** One amount field per kind, so switching kind keeps what was typed for each. */
export const INTERVENTION_AMOUNT_FIELDS: Record<InterventionKind, NumericFieldSpec> = {
  tax: { ...spec("Tax", "per_unit", "Tax per unit t", "$ per unit"), name: "tax_per_unit" },
  subsidy: {
    ...spec("Subsidy", "per_unit", "Subsidy per unit s", "$ per unit"),
    name: "subsidy_per_unit",
  },
  price_ceiling: {
    ...spec("PriceCeiling", "price", "Maximum price", "$"),
    name: "ceiling_price",
  },
  price_floor: { ...spec("PriceFloor", "price", "Minimum price", "$"), name: "floor_price" },
};

/** The fields the form checks for a given kind: the curves and that kind's amount. */
export function interventionFields(kind: InterventionKind): NumericFieldSpec[] {
  return [...INTERVENTION_CURVE_FIELDS, INTERVENTION_AMOUNT_FIELDS[kind]];
}

export type InterventionForm = {
  values: Record<string, string>;
  kind: InterventionKind;
  side: Side;
};

/** The form's state from a (possibly partial) request: the contract's default where absent. */
export function toInterventionForm(r: Partial<InterventionRequest>): InterventionForm {
  const values: Record<string, string> = {};
  for (const f of [...INTERVENTION_CURVE_FIELDS, ...Object.values(INTERVENTION_AMOUNT_FIELDS)]) {
    values[f.name] = String(f.default);
  }
  for (const f of INTERVENTION_CURVE_FIELDS) {
    const v = (r as Record<string, unknown>)[f.name];
    if (typeof v === "number") values[f.name] = String(v);
  }
  // The contract's default intervention is a tax levied on sellers.
  let kind: InterventionKind = "tax";
  let side: Side = "sellers";
  const iv = r.intervention;
  if (iv) {
    kind = iv.kind ?? "tax";
    if (iv.kind === "tax" || iv.kind === "subsidy" || iv.kind === undefined) {
      const t = iv as { per_unit?: number; levied_on: Side };
      if (typeof t.per_unit === "number")
        values[INTERVENTION_AMOUNT_FIELDS[kind].name] = String(t.per_unit);
      side = t.levied_on;
    } else {
      const c = iv as { price?: number };
      if (typeof c.price === "number")
        values[INTERVENTION_AMOUNT_FIELDS[kind].name] = String(c.price);
    }
  }
  return { values, kind, side };
}

/** The request from the form (the server checks the rest, such as where a control binds). */
export function toInterventionRequest(form: InterventionForm): InterventionRequest {
  const { values, kind, side } = form;
  const amount = Number(values[INTERVENTION_AMOUNT_FIELDS[kind].name]);
  const intervention =
    kind === "tax" || kind === "subsidy"
      ? { kind, per_unit: amount, levied_on: side }
      : { kind, price: amount };
  const curves = Object.fromEntries(
    INTERVENTION_CURVE_FIELDS.map((f) => [f.name, Number(values[f.name])]),
  );
  return { ...curves, intervention } as unknown as InterventionRequest;
}
