import { describe, expect, it } from "vitest";

import type { TwoBodyResponse } from "@/lib/api/client";
import { withClosest } from "./closest";

/**
 * A made-up orbit with r between 1 and 9, period 10 and G m₁m₂ = 10, so the potential energy is
 * −10/r and the total is −10/(2a) = −1. Closest at t = 3, 13, 23 (M0 = −0.3 turns).
 */
function orbit(t: number[], M0 = -0.6 * Math.PI, e = 0.8) {
  const r = t.map(() => 5);
  return {
    samples: {
      t,
      r,
      kinetic: r.map((x) => 10 / x - 1),
      potential: r.map((x) => -10 / x),
      total: r.map(() => -1),
    },
    elements: { M0, e, period: 10, periapsis: 1 },
  } as unknown as TwoBodyResponse;
}

describe("withClosest", () => {
  it("puts every closest approach in, at the same depth, with energies that add to the total", () => {
    const out = withClosest(orbit([0, 7, 14, 21, 28]));
    const at = out.t.flatMap((t, i) => (out.r[i] === 1 ? [[t, i] as const] : []));
    expect(at.map(([t]) => Number(t.toFixed(9)))).toEqual([3, 13, 23]);
    for (const [, i] of at) {
      expect(out.potential[i]).toBeCloseTo(-10, 12);
      expect(out.kinetic[i]).toBeCloseTo(9, 12);
    }
    expect(out.t).toEqual([...out.t].sort((a, b) => a - b));
  });

  it("puts in several between two samples, and none twice", () => {
    expect(withClosest(orbit([0, 30])).t).toHaveLength(5);
    // Starting at the closest point: the start and the end are samples already.
    expect(withClosest(orbit([0, 5, 10], 0)).t).toEqual([0, 5, 10]);
  });

  it("leaves a circle alone", () => {
    expect(withClosest(orbit([0, 7, 14], 0, 0)).t).toEqual([0, 7, 14]);
  });
});
