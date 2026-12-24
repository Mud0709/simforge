import type { InequalityRequest } from "@/lib/api/client";
import { DECIMAL, type NumericFieldSpec, spec } from "@/lib/fields";

/** The inequality lab's numeric fields (Track A, E8). */
export const INEQUALITY_FIELDS = [
  spec("InequalityRequest", "tax_rate", "Tax rate t", "fraction of income, 0 to 0.95", {
    letter: "t",
    plain: "The part of income that goes to the government. 0.2 is 20%.",
  }),
  spec("InequalityRequest", "transfer_share", "Share of revenue returned s", "fraction, 0 to 1", {
    letter: "s",
    plain: "How much of the tax is handed out again, the same to everyone.",
  }),
] as const satisfies readonly NumericFieldSpec[];

/** With bands, the tax rate above is the main rate, paid between these two incomes. */
export const BAND_FIELDS = [
  spec("TaxBands", "allowance", "No tax up to", "income", {
    slider: { min: 0, max: 50, step: 1 },
    plain: "Income below this is not taxed.",
  }),
  spec("TaxBands", "higher_from", "Higher rate above", "income", {
    slider: { min: 1, max: 100, step: 1 },
    plain: "Income above this pays the higher rate.",
  }),
  spec("TaxBands", "higher_rate", "Higher rate", "fraction, 0 to 0.95", {
    plain: "The part taken from income above that.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const TAX_SYSTEMS = [
  { value: "flat", label: "One rate for everyone" },
  { value: "bands", label: "Tax bands" },
] as const;

export const DEFAULT_SHARES = "6, 11, 16, 22, 45";
export const MIN_GROUPS = 2;
export const MAX_GROUPS = 20;

/** Reads "6, 11, 16" (commas, spaces, semicolons or new lines) into numbers, or an error. */
export function parseShares(text: string): { values: number[]; error: string | null } {
  const parts = text
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
  if (parts.length < MIN_GROUPS || parts.length > MAX_GROUPS) {
    return {
      values: [],
      error: `Enter between ${MIN_GROUPS} and ${MAX_GROUPS} group incomes (you entered ${parts.length}).`,
    };
  }
  const values: number[] = [];
  for (const [i, p] of parts.entries()) {
    const v = Number(p);
    if (!DECIMAL.test(p) || !Number.isFinite(v)) {
      return { values: [], error: `Group ${i + 1}: "${p}" is not a number.` };
    }
    if (v < 0) return { values: [], error: `Group ${i + 1}: an income cannot be negative.` };
    values.push(v);
  }
  if (values.every((v) => v === 0)) {
    return { values: [], error: "At least one group needs a positive income." };
  }
  return { values, error: null };
}

/** The form's text values (the contract's defaults if absent). */
export function toInequalityFormValues(r: Partial<InequalityRequest>): Record<string, string> {
  const values: Record<string, string> = {
    income_shares: r.income_shares ? r.income_shares.join(", ") : DEFAULT_SHARES,
    tax_system: r.bands ? "bands" : "flat",
  };
  for (const f of INEQUALITY_FIELDS) {
    const v = (r as Record<string, unknown>)[f.name];
    values[f.name] = String(typeof v === "number" ? v : f.default);
  }
  for (const f of BAND_FIELDS) {
    const v = (r.bands as Record<string, unknown> | null | undefined)?.[f.name];
    values[f.name] = String(typeof v === "number" ? v : f.default);
  }
  return values;
}

/** The request from the form's text values (the server checks the rest). */
export function toInequalityRequest(values: Record<string, string>): InequalityRequest {
  return {
    income_shares: parseShares(values.income_shares ?? "").values,
    tax_rate: Number(values.tax_rate),
    transfer_share: Number(values.transfer_share),
    ...(values.tax_system === "bands" && {
      bands: Object.fromEntries(BAND_FIELDS.map((f) => [f.name, Number(values[f.name])])),
    }),
  } as InequalityRequest;
}
