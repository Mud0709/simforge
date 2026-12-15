import { describe, expect, it } from "vitest";

import {
  type Economy,
  halfLife,
  lambda,
  outputOf,
  stepK,
  steadyConsumption,
  steadyK,
} from "./solowModel";

const E: Economy = { alpha: 0.33, delta: 0.05, n: 0.01, g: 0.02 };

describe("Solow model", () => {
  it("the steady state is a fixed point of the yearly step (independent of the formula's derivation)", () => {
    for (const s of [0.1, 0.25, 0.4]) {
      const k = steadyK(E, s);
      expect(stepK(E, s, k)).toBeCloseTo(k, 12);
    }
  });
  it("at the steady state, investment equals break-even investment: s k^alpha = lambda k", () => {
    const s = 0.3;
    const k = steadyK(E, s);
    expect(s * outputOf(E, k)).toBeCloseTo(lambda(E) * k, 12);
  });
  it("capital rises towards k* from below and falls towards it from above, without overshooting", () => {
    const s = 0.3;
    const ks = steadyK(E, s);
    let lo = 0.1 * ks;
    let hi = 3 * ks;
    for (let t = 0; t < 400; t++) {
      const nlo = stepK(E, s, lo);
      const nhi = stepK(E, s, hi);
      expect(nlo).toBeGreaterThan(lo);
      expect(nlo).toBeLessThan(ks);
      expect(nhi).toBeLessThan(hi);
      expect(nhi).toBeGreaterThan(ks);
      lo = nlo;
      hi = nhi;
    }
    expect(lo / ks).toBeCloseTo(1, 6);
    expect(hi / ks).toBeCloseTo(1, 6);
  });
  it("the half-life matches a direct simulation of the gap (within one year, empirical)", () => {
    const s = 0.3;
    const ks = steadyK(E, s);
    let k = ks * 1.01; // start close, where the linear rate applies
    const gap0 = k - ks;
    let t = 0;
    while (k - ks > gap0 / 2) {
      k = stepK(E, s, k);
      t++;
    }
    expect(Math.abs(t - halfLife(E))).toBeLessThan(1);
  });
  it("the golden rule: long-run consumption is highest when the saving rate equals alpha (grid search)", () => {
    let best = 0;
    let bestS = 0;
    for (let s = 0.01; s < 0.99; s += 0.001) {
      const c = steadyConsumption(E, s);
      if (c > best) {
        best = c;
        bestS = s;
      }
    }
    expect(bestS).toBeCloseTo(E.alpha, 2);
  });
});
