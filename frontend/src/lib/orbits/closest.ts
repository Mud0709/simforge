/**
 * The distance and energies of an orbit with every closest approach put in. A stretched orbit
 * passes its closest point in hours and is sampled every few days, so the samples alone draw each
 * pass at another depth although all are the same.
 */
import type { TwoBodyResponse } from "@/lib/api/client";

export interface Passes {
  t: number[];
  r: number[];
  kinetic: number[];
  potential: number[];
}

export function withClosest({ samples: s, elements: el }: TwoBodyResponse): Passes {
  const out: Passes = { t: [], r: [], kinetic: [], potential: [] };
  const [start, end] = [s.t[0] ?? 0, s.t.at(-1) ?? 0];
  // The mean anomaly grows evenly from M0 and is a multiple of 2π at each closest approach.
  const turn = 2 * Math.PI;
  const first = (((-el.M0 / turn) % 1) + 1) % 1;
  let next = first * el.period;
  // The potential energy goes as 1/r, and the total stays what it was.
  const total = s.total[0]!;
  const potential = (s.potential[0]! * s.r[0]!) / el.periapsis;
  const push = (t: number, r: number, ke: number, pe: number) => {
    out.t.push(t);
    out.r.push(r);
    out.kinetic.push(ke);
    out.potential.push(pe);
  };
  s.t.forEach((t, i) => {
    while (el.e > 1e-9 && next < t && next > start && next < end) {
      push(next, el.periapsis, total - potential, potential);
      next += el.period;
    }
    if (next <= t) next += el.period; // a sample already sits on it, or it is the start
    push(t, s.r[i]!, s.kinetic[i]!, s.potential[i]!);
  });
  return out;
}
