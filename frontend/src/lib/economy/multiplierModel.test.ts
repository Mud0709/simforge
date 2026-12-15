import { describe, expect, it } from "vitest";

import { leaks, multiplier, respent, rounds, withdrawal } from "./multiplierModel";

const P = { mpc: 0.8, tax: 0.2, imports: 0.1 };

describe("multiplier", () => {
  it("the leaks add up to one minus the re-spent share (two routes to the same w)", () => {
    for (const q of [P, { mpc: 0.9, tax: 0, imports: 0 }, { mpc: 0.5, tax: 0.3, imports: 0.2 }]) {
      expect(withdrawal(q)).toBeCloseTo(1 - respent(q), 14);
    }
  });
  it("the textbook case: MPC 0.8, no tax or imports, gives a multiplier of 5", () => {
    expect(multiplier({ mpc: 0.8, tax: 0, imports: 0 })).toBeCloseTo(5, 12);
  });
  it("the first leaks follow MPS = 1 - c, MPT = tau, MPM = m when tau = 0", () => {
    const l = leaks({ mpc: 0.75, tax: 0, imports: 0.1 });
    expect(l.saved).toBeCloseTo(0.25, 14);
    expect(l.taxed).toBe(0);
    expect(l.imported).toBe(0.1);
  });
  it("the sum of the first N rounds equals G (1 - b^N) / (1 - b), and tends to G / w", () => {
    const G = 10;
    const b = respent(P);
    const N = 12;
    const sum = rounds(P, G, N).reduce((a, x) => a + x, 0);
    expect(sum).toBeCloseTo((G * (1 - Math.pow(b, N))) / (1 - b), 10);
    const long = rounds(P, G, 400).reduce((a, x) => a + x, 0);
    expect(long).toBeCloseTo(G * multiplier(P), 8);
  });
  it("matches the lab's recurrence dY_t = G + b dY_{t-1} step by step", () => {
    const G = 10;
    const b = respent(P);
    let dy = G;
    let cum = 0;
    rounds(P, G, 30).forEach((r, t) => {
      cum += r;
      if (t > 0) dy = G + b * dy;
      expect(cum).toBeCloseTo(dy, 10);
    });
  });
});
