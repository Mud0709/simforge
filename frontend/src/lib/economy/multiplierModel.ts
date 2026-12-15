/**
 * The expenditure multiplier with a permanent extra spending of G per period, as in the exact lab
 * (backend `economy/multiplier/simulation.py`): dY_t = G + b dY_{t-1}, with
 * b = c (1 - tau) - m the share of extra income that is re-spent on domestic output, and
 * w = 1 - b = MPS + MPT + MPM the share that leaks out. The long-run change is G / w.
 */
export type Propensities = { mpc: number; tax: number; imports: number };

/** b = c (1 - tau) - m. */
export const respent = (p: Propensities): number => p.mpc * (1 - p.tax) - p.imports;

/** The three leaks, as shares of an extra unit of income (the direct sum, not 1 - b). */
export function leaks(p: Propensities): { saved: number; taxed: number; imported: number } {
  return { saved: (1 - p.mpc) * (1 - p.tax), taxed: p.tax, imported: p.imports };
}

export const withdrawal = (p: Propensities): number => {
  const l = leaks(p);
  return l.saved + l.taxed + l.imported;
};

/** The multiplier 1 / w (long-run change in output per unit of permanent extra spending). */
export const multiplier = (p: Propensities): number => 1 / withdrawal(p);

/** Round k adds G b^k to output, k = 0, 1, 2, ... */
export function rounds(p: Propensities, G: number, count: number): number[] {
  const b = respent(p);
  return Array.from({ length: count }, (_, k) => G * Math.pow(b, k));
}
