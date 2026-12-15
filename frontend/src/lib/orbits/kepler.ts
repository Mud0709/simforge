/**
 * A planet orbiting a star of one solar mass, in astronomical units (AU) and years.
 * In these units GM = 4 pi^2 AU^3/yr^2 (Kepler's third law with T in years and a in AU).
 * The planet starts on the +x axis at distance r0 with a purely tangential speed v0, moving
 * counter-clockwise. Only closed (bound) orbits are described; the orbit is exact (Kepler's
 * equation solved by Newton's method), not stepped.
 */
export const GM = 4 * Math.PI * Math.PI; // AU^3 / yr^2
export const KMS_PER_AU_YR = 4.740470446; // 1 AU/yr in km/s (1.495978707e8 km / 3.15576e7 s)

export type Orbit = {
  bound: boolean;
  a: number;
  e: number;
  period: number;
  rp: number;
  ra: number;
  /** speed needed to stay on a circle at r0, and the escape speed there (AU/yr) */
  vCircular: number;
  vEscape: number;
  /** true if the start is the closest point (planet launched at or above circular speed) */
  startsAtPeriapsis: boolean;
};

/** Orbit from the starting distance r0 (AU) and tangential speed v0 (AU/yr). */
export function orbitFrom(r0: number, v0: number): Orbit {
  const vCircular = Math.sqrt(GM / r0);
  const vEscape = Math.sqrt((2 * GM) / r0);
  const energy = 0.5 * v0 * v0 - GM / r0; // per unit mass
  const bound = energy < 0;
  if (!bound) {
    return {
      bound,
      a: Infinity,
      e: NaN,
      period: Infinity,
      rp: NaN,
      ra: NaN,
      vCircular,
      vEscape,
      startsAtPeriapsis: true,
    };
  }
  const a = -GM / (2 * energy);
  const h = r0 * v0;
  const e = Math.sqrt(Math.max(0, 1 + (2 * energy * h * h) / (GM * GM)));
  return {
    bound,
    a,
    e,
    period: 2 * Math.PI * Math.sqrt((a * a * a) / GM),
    rp: a * (1 - e),
    ra: a * (1 + e),
    vCircular,
    vEscape,
    startsAtPeriapsis: v0 >= vCircular,
  };
}

/** Solves Kepler's equation E - e sin E = M for the eccentric anomaly E. */
export function solveKepler(M: number, e: number): number {
  const m = ((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let E = e < 0.8 ? m : Math.PI;
  for (let i = 0; i < 60; i++) {
    const f = E - e * Math.sin(E) - m;
    const d = f / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-14) break;
  }
  return E + (M - m);
}

/** Position (AU) of the planet at time t (years). */
export function positionAt(o: Orbit, t: number): { x: number; y: number } {
  const n = (2 * Math.PI) / o.period;
  const M0 = o.startsAtPeriapsis ? 0 : Math.PI;
  const E = solveKepler(M0 + n * t, o.e);
  const px = o.a * (Math.cos(E) - o.e);
  const py = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(E);
  return o.startsAtPeriapsis ? { x: px, y: py } : { x: -px, y: -py };
}

/** Speed (AU/yr) at distance r on this orbit: the vis-viva equation. */
export const visViva = (r: number, a: number): number => Math.sqrt(GM * (2 / r - 1 / a));
