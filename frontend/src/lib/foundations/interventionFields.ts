import type { InterventionRequest } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The government intervention lab's fields (Track A, A3), as the form shows them. */
export const INTERVENTION_CURVE_FIELDS = [
  spec("InterventionRequest", "demand_intercept", "Demand intercept a", "units", {
    letter: "a",
    plain: "How many people would buy if it were free.",
  }),
  spec("InterventionRequest", "demand_slope", "Demand slope b", "units per $1", {
    letter: "b",
    plain: "How many fewer they buy when it costs $1 more.",
  }),
  spec("InterventionRequest", "supply_intercept", "Supply intercept c", "units", {
    letter: "c",
    plain: "Sets where supply starts. Minus means firms need a price above 0.",
  }),
  spec("InterventionRequest", "supply_slope", "Supply slope d", "units per $1", {
    letter: "d",
    plain: "How many more firms sell when the price is $1 higher.",
  }),
] as const satisfies readonly NumericFieldSpec[];

/** The same four settings in a job market, where firms buy and workers sell. */
const JOB_WORDS: Record<string, string> = {
  demand_intercept: "How many workers firms would want if the wage were 0.",
  demand_slope: "How many fewer workers firms want when the wage is $1 higher.",
  supply_intercept:
    "Sets where the supply of workers starts. Minus means the wage must reach some level before anyone works.",
  supply_slope: "How many more people want to work when the wage is $1 higher.",
};

/** The curves' settings, in the words of the policy's own market. */
export const curveFields = (kind: InterventionKind): NumericFieldSpec[] =>
  INTERVENTION_CURVE_FIELDS.map((f) =>
    kind === "minimum_wage" ? { ...f, plain: JOB_WORDS[f.name] } : f,
  );

export type InterventionKind =
  "tax" | "percentage_tax" | "subsidy" | "price_ceiling" | "price_floor" | "minimum_wage";
export type Side = "sellers" | "buyers";

export const INTERVENTION_KINDS: { kind: InterventionKind; label: string }[] = [
  { kind: "tax", label: "Tax per unit" },
  { kind: "percentage_tax", label: "Percentage tax" },
  { kind: "subsidy", label: "Subsidy per unit" },
  { kind: "price_ceiling", label: "Maximum price (ceiling)" },
  { kind: "price_floor", label: "Minimum price (floor)" },
  { kind: "minimum_wage", label: "Minimum wage" },
];

/** One amount field per kind, so switching kind keeps what was typed for each. */
export const INTERVENTION_AMOUNT_FIELDS: Record<InterventionKind, NumericFieldSpec> = {
  tax: {
    ...spec("Tax", "per_unit", "Tax per unit t", "$ per unit", {
      letter: "t",
      plain: "What the government takes on every unit sold.",
    }),
    name: "tax_per_unit",
  },
  percentage_tax: {
    ...spec("PercentageTax", "percent", "Tax rate", "% of the price", {
      slider: { min: 1, max: 100, step: 1 },
      plain: "The tax as a share of the price, like VAT.",
    }),
    name: "tax_percent",
  },
  subsidy: {
    ...spec("Subsidy", "per_unit", "Subsidy per unit s", "$ per unit", {
      letter: "s",
      plain: "What the government adds on every unit sold.",
    }),
    name: "subsidy_per_unit",
  },
  price_ceiling: {
    ...spec("PriceCeiling", "price", "Maximum price", "$", {
      plain: "Nobody may ask more than this.",
    }),
    name: "ceiling_price",
  },
  price_floor: {
    ...spec("PriceFloor", "price", "Minimum price", "$", {
      plain: "Nobody may sell for less than this.",
    }),
    name: "floor_price",
  },
  minimum_wage: {
    ...spec("MinimumWage", "wage", "Minimum wage", "$", {
      plain: "The lowest wage a firm may pay.",
    }),
    name: "minimum_wage",
  },
};

/** What the amount is called in each policy's request. */
const AMOUNT_KEYS: Record<InterventionKind, string> = {
  tax: "per_unit",
  percentage_tax: "percent",
  subsidy: "per_unit",
  price_ceiling: "price",
  price_floor: "price",
  minimum_wage: "wage",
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
    const amount = (iv as Record<string, unknown>)[AMOUNT_KEYS[kind]];
    if (typeof amount === "number") values[INTERVENTION_AMOUNT_FIELDS[kind].name] = String(amount);
    if ("levied_on" in iv) side = iv.levied_on;
  }
  return { values, kind, side };
}

/** The request from the form (the server checks the rest, such as where a control binds). */
export function toInterventionRequest(form: InterventionForm): InterventionRequest {
  const { values, kind, side } = form;
  const amount = Number(values[INTERVENTION_AMOUNT_FIELDS[kind].name]);
  const intervention = {
    kind,
    [AMOUNT_KEYS[kind]]: amount,
    ...(kind === "tax" || kind === "subsidy" ? { levied_on: side } : {}),
  };
  const curves = Object.fromEntries(
    INTERVENTION_CURVE_FIELDS.map((f) => [f.name, Number(values[f.name])]),
  );
  return { ...curves, intervention } as unknown as InterventionRequest;
}
