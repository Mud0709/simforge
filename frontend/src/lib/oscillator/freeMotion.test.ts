import { describe, expect, it } from "vitest";

import {
  type FreeParams,
  energyShares,
  halvingTime,
  naturalPeriod,
  regime,
  stateAt,
} from "./freeMotion";

const base: FreeParams = { mass: 1, stiffness: 25, damping: 0 };

describe("free damped oscillator, closed form", () => {
  it("undamped: x = x0 cos(w0 t) (independent textbook result), w0 = 5", () => {
    for (const t of [0, 0.3, 1.1, 2.7]) {
      const s = stateAt(base, 0.1, 0, t);
      expect(s.x).toBeCloseTo(0.1 * Math.cos(5 * t), 12);
      expect(s.v).toBeCloseTo(-0.5 * Math.sin(5 * t), 12);
    }
  });

  it("critical damping, m=1 k=1 b=2, x0=1 v0=0: x = (1 + t) e^-t", () => {
    const p = { mass: 1, stiffness: 1, damping: 2 };
    for (const t of [0.5, 2, 5])
      expect(stateAt(p, 1, 0, t).x).toBeCloseTo((1 + t) * Math.exp(-t), 12);
  });

  it("overdamped m=1 k=2 b=3 (roots -1, -2), x0=1, v0=0: x = 2e^-t - e^-2t", () => {
    const p = { mass: 1, stiffness: 2, damping: 3 };
    for (const t of [0, 0.4, 3])
      expect(stateAt(p, 1, 0, t).x).toBeCloseTo(2 * Math.exp(-t) - Math.exp(-2 * t), 12);
  });

  it("satisfies m x'' + b x' + k x = 0 (central difference, underdamped)", () => {
    const p = { mass: 1.3, stiffness: 40, damping: 1.7 };
    const h = 1e-4;
    const t = 0.9;
    const f = (u: number) => stateAt(p, 0.1, 0.2, u).x;
    const acc = (f(t + h) - 2 * f(t) + f(t - h)) / (h * h);
    const vel = (f(t + h) - f(t - h)) / (2 * h);
    const residual = p.mass * acc + p.damping * vel + p.stiffness * f(t);
    // Finite-difference error scale ~ h^2 * |x''''| (about 1e-8 * 1e4 here); 1e-3 is safe.
    expect(Math.abs(residual)).toBeLessThan(1e-3);
  });

  it("velocity is the derivative of position", () => {
    const p = { mass: 1, stiffness: 25, damping: 0.5 };
    const h = 1e-6;
    const num = (stateAt(p, 0.1, 0, 1 + h).x - stateAt(p, 0.1, 0, 1 - h).x) / (2 * h);
    expect(stateAt(p, 0.1, 0, 1).v).toBeCloseTo(num, 6);
  });

  it("energy shares sum to 1, and are all heat-free with no damping", () => {
    const s = stateAt(base, 0.1, 0, 0.7);
    const e = energyShares(base, 0.1, 0, s);
    expect(e.movement + e.spring + e.heat).toBeCloseTo(1, 12);
    expect(e.heat).toBeCloseTo(0, 12);
  });

  it("with damping, heat grows toward 1", () => {
    const p = { ...base, damping: 2 };
    const e = energyShares(p, 0.1, 0, stateAt(p, 0.1, 0, 30));
    expect(e.heat).toBeGreaterThan(0.99);
  });

  it("period and halving time: T = 2 pi / 5, t_half = ln2 / gamma", () => {
    expect(naturalPeriod(base)).toBeCloseTo((2 * Math.PI) / 5, 12);
    expect(halvingTime(base)).toBeNull();
    expect(halvingTime({ ...base, damping: 0.5 })).toBeCloseTo(Math.LN2 / 0.25, 12);
  });

  it("regime thresholds", () => {
    expect(regime({ ...base, damping: 0.5 })).toBe("underdamped");
    expect(regime({ ...base, damping: 10 })).toBe("critical");
    expect(regime({ ...base, damping: 20 })).toBe("overdamped");
  });
});
