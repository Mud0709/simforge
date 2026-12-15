import { describe, expect, it } from "vitest";

import { halfLife, simulate } from "./adAsModel";

const E = { eta: 1.2, kappa: 0.6 };

describe("AD-AS gap model", () => {
  it("each period satisfies both curves: x on AD, and p on SRAS (checked from the definitions)", () => {
    const path = simulate(E, "demand", 3, 15);
    for (let t = 1; t < path.length; t++) {
      const { x, p, d, m, s } = path[t]!;
      expect(x).toBeCloseTo(d + E.eta * (m - p), 12);
      expect(p).toBeCloseTo(path[t - 1]!.p + E.kappa * x + s, 12);
    }
  });
  it("a demand shock: output jumps, then returns to potential while prices settle at d / eta", () => {
    const path = simulate(E, "demand", 3, 200);
    expect(path[1]!.x).toBeGreaterThan(0);
    expect(path[200]!.x).toBeCloseTo(0, 10);
    expect(path[200]!.p).toBeCloseTo(3 / E.eta, 10); // long run: x = 0 on AD gives p = m + d / eta
  });
  it("a money shock is neutral in the long run: prices end up at the money change, output back to 0", () => {
    const path = simulate(E, "money", 2, 200);
    expect(path[200]!.p).toBeCloseTo(2, 10);
    expect(path[200]!.x).toBeCloseTo(0, 10);
  });
  it("a one-off cost shock lowers output, then both output and prices return to the baseline", () => {
    const path = simulate(E, "cost", 2, 200);
    expect(path[1]!.x).toBeLessThan(0);
    expect(path[1]!.p).toBeGreaterThan(0);
    expect(path[200]!.x).toBeCloseTo(0, 10);
    expect(path[200]!.p).toBeCloseTo(0, 10);
  });
  it("the output gap decays by the same factor phi each period, so it halves every halfLife periods", () => {
    const path = simulate(E, "demand", 3, 60);
    const phi = 1 / (1 + E.eta * E.kappa);
    expect(path[11]!.x / path[10]!.x).toBeCloseTo(phi, 12);
    expect(Math.pow(phi, halfLife(E))).toBeCloseTo(0.5, 12);
  });
});
