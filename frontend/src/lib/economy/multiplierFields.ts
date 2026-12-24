import type { ShockValues } from "@/components/ShockListEditor";
import { type NumericFieldSpec, spec } from "@/lib/fields";

export const ECONOMY_FIELDS = [
  spec("MultiplierParameters", "mpc", "MPC c", "of disposable income", {
    letter: "c",
    plain: "How much of each extra 1 that people keep after tax they spend.",
  }),
  spec("MultiplierParameters", "tax_rate", "Tax rate τ", "of income", {
    letter: "τ",
    plain: "The part of all income that goes to tax.",
  }),
  spec("MultiplierParameters", "import_propensity", "Import propensity m", "of income", {
    letter: "m",
    plain: "The part of extra income that buys things from abroad.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const SPENDING_FIELDS = [
  spec("MultiplierParameters", "autonomous_consumption", "Autonomous consumption C̄", "per period", {
    letter: "C̄",
    plain: "What people would spend even with no income.",
  }),
  spec("MultiplierParameters", "investment", "Investment Ī", "per period", {
    letter: "Ī",
    plain: "What firms spend on machines and buildings.",
  }),
  spec("MultiplierParameters", "government_spending", "Government spending Ḡ", "per period", {
    letter: "Ḡ",
    plain: "What the government spends.",
  }),
  spec("MultiplierParameters", "exports", "Exports X̄", "per period", {
    slider: { min: 0, max: 200, step: 5 },
    letter: "X̄",
    plain: "What other countries buy from here.",
  }),
  spec("MultiplierParameters", "lump_sum_tax", "Lump-sum tax T̄", "per period", {
    slider: { min: -200, max: 200, step: 5 },
    letter: "T̄",
    plain: "A tax that is the same whatever people earn.",
  }),
  spec("MultiplierRequest", "horizon", "Horizon", "periods", {
    plain: "How many periods to follow.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const ALL_MULTIPLIER_FIELDS: readonly NumericFieldSpec[] = [
  ...ECONOMY_FIELDS,
  ...SPENDING_FIELDS,
];

export const MAX_SHOCKS = 4;

export const SHOCK_KINDS = [
  ["government_spending", "Government spending"],
  ["lump_sum_tax", "Lump-sum tax"],
  ["private_demand", "Private demand"],
] as const;

// The API gives ShockProfile.size no bounds; the plan's D4 limit |size| <= 1e4 is checked here
// and by the server's own validators. Start and persistence bounds mirror the schema.
export const SHOCK_FIELDS = [
  {
    name: "size",
    label: "Size",
    unit: "per period",
    min: -1e4,
    max: 1e4,
    slider: { min: -200, max: 200, step: 5 },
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

/** The default shock: a permanent +10 change in government spending from period 5. */
export const DEFAULT_SHOCK: ShockValues = {
  kind: "government_spending",
  size: "10",
  start_period: "5",
  persistence: "1",
};
