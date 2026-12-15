/**
 * AD-AS in gap form (log points / per cent from the baseline), as in the exact lab (backend
 * `economy/ad_as/simulation.py`). Aggregate demand x = d + eta (m - p); short-run aggregate
 * supply p_t = p_{t-1} + kappa x + s (firms expect last period's prices); long-run supply x = 0.
 * Solving the two for the price level each period gives
 *   p_t = phi (p_{t-1} + kappa d + kappa eta m + s),   phi = 1 / (1 + eta kappa).
 */
export type AdAsEconomy = { eta: number; kappa: number };
export type ShockKind = "demand" | "money" | "cost";

export type Period = { t: number; x: number; p: number; d: number; m: number; s: number };

/**
 * Period 0 is the baseline (everything zero). From period 1: a demand or money shock stays at
 * `size`; a cost shock hits SRAS in period 1 only.
 */
export function simulate(e: AdAsEconomy, kind: ShockKind, size: number, periods: number): Period[] {
  const phi = 1 / (1 + e.eta * e.kappa);
  const out: Period[] = [{ t: 0, x: 0, p: 0, d: 0, m: 0, s: 0 }];
  for (let t = 1; t <= periods; t++) {
    const d = kind === "demand" ? size : 0;
    const m = kind === "money" ? size : 0;
    const s = kind === "cost" && t === 1 ? size : 0;
    const prev = out[t - 1]!.p;
    const p = phi * (prev + e.kappa * d + e.kappa * e.eta * m + s);
    const x = d + e.eta * (m - p);
    out.push({ t, x, p, d, m, s });
  }
  return out;
}

/** Periods for the output gap to halve: ln 2 / ln(1 + eta kappa). */
export const halfLife = (e: AdAsEconomy): number => Math.log(2) / Math.log1p(e.eta * e.kappa);
