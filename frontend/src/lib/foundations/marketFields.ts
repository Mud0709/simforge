import type { MarketRequest } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The market lab's fields (Track A, A1), grouped as the form shows them. */
export const MARKET_CURVE_FIELDS = [
  spec("MarketRequest", "demand_intercept", "Demand intercept a", "units", {
    letter: "a",
    plain: "How many people would buy if it were free.",
  }),
  spec("MarketRequest", "demand_slope", "Demand slope b", "units per $1", {
    letter: "b",
    plain: "How many fewer they buy when it costs $1 more.",
  }),
  spec("MarketRequest", "supply_intercept", "Supply intercept c", "units", {
    letter: "c",
    plain: "Sets where supply starts. Minus means firms need a price above 0.",
  }),
  spec("MarketRequest", "supply_slope", "Supply slope d", "units per $1", {
    letter: "d",
    plain: "How many more firms sell when the price is $1 higher.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const MARKET_SHIFT_FIELDS = [
  spec("MarketRequest", "demand_shift", "Shift demand by", "units", {
    plain: "How many more people want at every price.",
  }),
  spec("MarketRequest", "supply_shift", "Shift supply by", "units", {
    slider: { min: -1000, max: 1000, step: 20 },
    plain: "How many more firms offer at every price.",
  }),
  spec("MarketRequest", "price_gap", "Examine a price above equilibrium by", "$", {
    slider: { min: -5, max: 5, step: 0.5 },
    plain: "Look at what happens when the price is too high or too low.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const MARKET_ELASTICITY_FIELDS = [
  spec("MarketRequest", "price_change_pct", "Price change for PED and PES", "%", {
    plain: "The price step used to measure how strongly people and firms react.",
  }),
  spec("MarketRequest", "income", "Income Y", "$ per period", {
    letter: "Y",
    plain: "What buyers earn.",
  }),
  spec("MarketRequest", "income_effect", "Income effect h", "units per $1 of income", {
    letter: "h",
    plain: "How many more they buy when they earn $1 more.",
  }),
  spec("MarketRequest", "income_change_pct", "Income change for YED", "%", {
    plain: "The income step used to measure the reaction.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const MARKET_FIELDS: readonly NumericFieldSpec[] = [
  ...MARKET_CURVE_FIELDS,
  ...MARKET_SHIFT_FIELDS,
  ...MARKET_ELASTICITY_FIELDS,
];

/** The form's text values for every field (the contract's default if absent). */
export function toMarketFormValues(r: Partial<MarketRequest>): Record<string, string> {
  return Object.fromEntries(
    MARKET_FIELDS.map((f) => {
      const v = (r as Record<string, unknown>)[f.name];
      return [f.name, String(typeof v === "number" ? v : f.default)];
    }),
  );
}

/** The request from the form's text values (the server checks the rest, such as P* > 0). */
export function toMarketRequest(values: Record<string, string>): MarketRequest {
  return Object.fromEntries(
    MARKET_FIELDS.map((f) => [f.name, Number(values[f.name])]),
  ) as unknown as MarketRequest;
}
