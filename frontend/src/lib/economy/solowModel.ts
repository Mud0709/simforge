/**
 * The Solow growth model in capital per effective worker k, in annual steps. This mirrors the
 * recurrence of the exact lab below (backend `economy/solow/simulation.py`):
 *
 *   k_next = (s k^alpha + (1 - delta) k) / D,   D = (1 + n)(1 + g),
 *   lambda = n + g + n g + delta,   k* = (s / lambda)^(1 / (1 - alpha)).
 */
export type Economy = { alpha: number; delta: number; n: number; g: number };

/** n + g + n g + delta, the rate at which capital per effective worker is diluted each year. */
export const lambda = (e: Economy): number => e.n + e.g + e.n * e.g + e.delta;

const growthFactor = (e: Economy): number => (1 + e.n) * (1 + e.g);

export function stepK(e: Economy, s: number, k: number): number {
  return (s * Math.pow(k, e.alpha) + (1 - e.delta) * k) / growthFactor(e);
}

export function steadyK(e: Economy, s: number): number {
  return Math.pow(s / lambda(e), 1 / (1 - e.alpha));
}

/** Output per effective worker, y = k^alpha. */
export const outputOf = (e: Economy, k: number): number => Math.pow(k, e.alpha);

/** Consumption per effective worker in the steady state, (1 - s) k*^alpha. */
export const steadyConsumption = (e: Economy, s: number): number =>
  (1 - s) * outputOf(e, steadyK(e, s));

/** Years for the gap to the steady state to halve (the contraction factor rho near k*). */
export function halfLife(e: Economy): number {
  const rho = (e.alpha * lambda(e) + 1 - e.delta) / growthFactor(e);
  return Math.log(0.5) / Math.log(rho);
}
