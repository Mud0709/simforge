import type { ShockValues } from "@/components/ShockListEditor";
import { type NumericFieldSpec, spec } from "@/lib/fields";

export const AD_AS_FIELDS = [
  spec("AdAsParameters", "eta", "AD slope η", "dimensionless", {
    letter: "η",
    plain: "How much less people buy when prices go up.",
  }),
  spec("AdAsParameters", "kappa", "SRAS slope κ", "dimensionless", {
    letter: "κ",
    plain: "How fast prices react when output is above or below normal.",
  }),
  spec("AdAsRequest", "horizon", "Horizon", "periods", { plain: "How many periods to follow." }),
] as const satisfies readonly NumericFieldSpec[];

export const AD_AS_MAX_SHOCKS = 4;

export const AD_AS_SHOCK_KINDS = [
  ["demand", "Demand"],
  ["fiscal", "Fiscal"],
  ["monetary", "Monetary"],
  ["cost_push", "Cost-push"],
] as const;

// The API gives ShockProfile.size no bounds; the plan's D3 limit |size| <= 100 log points is
// checked here and by the server. Start and persistence bounds mirror the schema.
export const AD_AS_SHOCK_FIELDS = [
  {
    name: "size",
    label: "Size",
    unit: "log points",
    min: -100,
    max: 100,
    slider: { min: -10, max: 10, step: 0.5 },
    plain: "How big the change is. A minus sign turns it round.",
  },
  {
    name: "start_period",
    label: "Start period",
    unit: "period",
    min: 1,
    integer: true,
    plain: "When it begins.",
  },
  {
    name: "persistence",
    label: "Persistence ρ",
    letter: "ρ",
    plain: "How much of it is left one period later.",
    unit: "0 = one-off, 1 = permanent",
    min: 0,
    max: 1,
  },
].map((f) => ({ description: "", default: 0, ...f })) satisfies NumericFieldSpec[];

/** The default shock: a permanent +5 log point monetary expansion from period 5. */
export const AD_AS_DEFAULT_SHOCK: ShockValues = {
  kind: "monetary",
  size: "5",
  start_period: "5",
  persistence: "1",
};
