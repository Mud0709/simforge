import type { ShockValues } from "@/components/ShockListEditor";
import { type NumericFieldSpec, spec } from "@/lib/fields";
import { AD_AS_MAX_SHOCKS, AD_AS_SHOCK_FIELDS, AD_AS_SHOCK_KINDS } from "./adAsFields";

export const NK3_FIELDS = [
  spec("Nk3Parameters", "a", "Rate sensitivity a", "dimensionless"),
  spec("Nk3Parameters", "kappa", "Phillips slope κ", "dimensionless"),
  spec("Nk3Parameters", "phi_pi", "Inflation response φ_π", "dimensionless"),
  spec("Nk3Parameters", "phi_x", "Output response φ_x", "dimensionless"),
  spec("Nk3Parameters", "beta", "Okun coefficient β", "dimensionless"),
  spec("Nk3Request", "horizon", "Horizon", "periods"),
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
