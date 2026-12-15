/**
 * The free (undriven) damped oscillator m x'' + b x' + k x = 0, in closed form.
 * Used by the drag-and-release playground. This is the exact solution, not the app's numerical
 * solver; the page labels it so. Inputs must be finite with m > 0, k > 0, b >= 0.
 */
export type Regime = "underdamped" | "critical" | "overdamped";

export interface FreeParams {
  mass: number;
  stiffness: number;
  damping: number;
}

export interface State {
  x: number;
  v: number;
}

/** omega0 = sqrt(k/m), gamma = b/2m, zeta = gamma/omega0. */
export function rates({ mass, stiffness, damping }: FreeParams) {
  const w0 = Math.sqrt(stiffness / mass);
  const gamma = damping / (2 * mass);
  return { w0, gamma, zeta: gamma / w0 };
}

/** Within 1% of zeta = 1 counts as critical, as the exact test would never be hit by a slider. */
export function regime(p: FreeParams): Regime {
  const { zeta } = rates(p);
  if (zeta < 0.99) return "underdamped";
  if (zeta <= 1.01) return "critical";
  return "overdamped";
}

/** Position and velocity at time t after release from (x0, v0). */
export function stateAt(p: FreeParams, x0: number, v0: number, t: number): State {
  const { w0, gamma, zeta } = rates(p);
  if (Math.abs(zeta - 1) < 1e-9) {
    const e = Math.exp(-gamma * t);
    const c = v0 + gamma * x0;
    return { x: e * (x0 + c * t), v: e * (v0 - gamma * c * t) };
  }
  if (zeta < 1) {
    const w = w0 * Math.sqrt(1 - zeta * zeta);
    const e = Math.exp(-gamma * t);
    const A = x0;
    const B = (v0 + gamma * x0) / w;
    const cos = Math.cos(w * t);
    const sin = Math.sin(w * t);
    return {
      x: e * (A * cos + B * sin),
      v: e * (-gamma * (A * cos + B * sin) + w * (-A * sin + B * cos)),
    };
  }
  const s = w0 * Math.sqrt(zeta * zeta - 1);
  const r1 = -gamma + s;
  const r2 = -gamma - s;
  const c2 = (v0 - r1 * x0) / (r2 - r1);
  const c1 = x0 - c2;
  const e1 = Math.exp(r1 * t);
  const e2 = Math.exp(r2 * t);
  return { x: c1 * e1 + c2 * e2, v: c1 * r1 * e1 + c2 * r2 * e2 };
}

/** Where the energy is: movement, stored in the spring, lost as heat; as fractions summing to 1. */
export function energyShares(p: FreeParams, x0: number, v0: number, s: State) {
  const total = 0.5 * p.stiffness * x0 * x0 + 0.5 * p.mass * v0 * v0;
  if (total <= 0) return { movement: 0, spring: 0, heat: 0 };
  const movement = (0.5 * p.mass * s.v * s.v) / total;
  const spring = (0.5 * p.stiffness * s.x * s.x) / total;
  const heat = Math.max(0, 1 - movement - spring);
  return { movement, spring, heat };
}

/** One full swing (2 pi / omega0), seconds. */
export function naturalPeriod(p: FreeParams): number {
  return (2 * Math.PI) / rates(p).w0;
}

/** Time for the swing height to halve, s; null with no damping. */
export function halvingTime(p: FreeParams): number | null {
  const { gamma } = rates(p);
  return gamma > 0 ? Math.LN2 / gamma : null;
}
