import type { ShockValues } from "@/components/ShockListEditor";
import { type NumericFieldSpec, spec } from "@/lib/fields";
import { AD_AS_MAX_SHOCKS, AD_AS_SHOCK_FIELDS, AD_AS_SHOCK_KINDS } from "./adAsFields";

export const NK3_FIELDS = [
  spec("Nk3Parameters", "a", "Rate sensitivity a", "dimensionless", {
    letter: "a",
    plain: "How much spending falls when borrowing gets 1 point dearer.",
  }),
  spec("Nk3Parameters", "kappa", "Phillips slope κ", "dimensionless", {
    letter: "κ",
    plain: "How much inflation rises when output is 1% above normal.",
  }),
  spec("Nk3Parameters", "phi_pi", "Inflation response φ_π", "dimensionless", {
    letter: "φ_π",
    plain: "How many points the bank raises the real rate for each point of extra inflation.",
  }),
  spec("Nk3Parameters", "phi_x", "Output response φ_x", "dimensionless", {
    letter: "φ_x",
    plain: "The same, for each 1% that output is above normal.",
  }),
  spec("Nk3Parameters", "beta", "Okun coefficient β", "dimensionless", {
    letter: "β",
    plain: "How many % output falls when unemployment rises by 1 point.",
  }),
  spec("Nk3Request", "horizon", "Horizon", "periods", { plain: "How many periods to follow." }),
] as const satisfies readonly NumericFieldSpec[];

// The shock kinds, count and bounds are AD-AS's (plan D3); only the size unit differs, since
// the size is in log points (demand, fiscal) or percentage points (monetary, cost-push).
export const NK3_MAX_SHOCKS = AD_AS_MAX_SHOCKS;
export const NK3_SHOCK_KINDS = AD_AS_SHOCK_KINDS;
export const NK3_SHOCK_FIELDS: NumericFieldSpec[] = AD_AS_SHOCK_FIELDS.map((f) =>
  f.name === "size"
    ? { ...f, unit: "log points (demand, fiscal) or percentage points (monetary, cost-push)" }
    : f,
);

/** The default shock: a +1 demand shift from period 5 that fades (persistence 0.8). */
export const NK3_DEFAULT_SHOCK: ShockValues = {
  kind: "demand",
  size: "1",
  start_period: "5",
  persistence: "0.8",
};

/** The NK gaps' short names, as graph tabs. */
export const NK3_TABS = {
  output_gap: "Output",
  inflation_gap: "Inflation",
  rate_gap: "Real rate",
  unemployment_gap: "Unemployment",
} as const;
