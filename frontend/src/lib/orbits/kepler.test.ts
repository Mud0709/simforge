import { describe, expect, it } from "vitest";

import { GM, KMS_PER_AU_YR, orbitFrom, positionAt, visViva } from "./kepler";

const vel = (o: ReturnType<typeof orbitFrom>, t: number, dt = 1e-6) => {
  const p = positionAt(o, t + dt);
  const m = positionAt(o, t - dt);
  return { x: (p.x - m.x) / (2 * dt), y: (p.y - m.y) / (2 * dt) };
};

describe("kepler orbit", () => {
  it("Earth: 1 AU at 29.78 km/s is a circle with a one-year period", () => {
    const v0 = (2 * Math.PI) / 1;
    expect(v0 * KMS_PER_AU_YR).toBeCloseTo(29.78, 1);
    const o = orbitFrom(1, v0);
    expect(o.e).toBeCloseTo(0, 6);
    expect(o.period).toBeCloseTo(1, 12);
  });
  it("Kepler's third law: T^2 = a^3 for several orbits", () => {
    for (const [r0, v0] of [
      [1, 5],
      [1, 8],
      [2, 4],
      [0.6, 11],
    ] as const) {
      const o = orbitFrom(r0, v0);
      expect(o.period ** 2).toBeCloseTo(o.a ** 3, 9);
    }
  });
  it("starts at (r0, 0) moving at v0 in the +y direction, either side of circular speed", () => {
    for (const v0 of [4, 6.5]) {
      const o = orbitFrom(1.5, v0);
      const p = positionAt(o, 0);
      expect(p.x).toBeCloseTo(1.5, 10);
      expect(p.y).toBeCloseTo(0, 10);
      const v = vel(o, 0);
      expect(v.x).toBeCloseTo(0, 5);
      expect(v.y).toBeCloseTo(v0, 5);
    }
  });
  it("energy and angular momentum from finite differences stay constant (independent check)", () => {
    const o = orbitFrom(1, 5);
    const e0 = 0.5 * 25 - GM / 1;
    for (const t of [0.05, 0.2, 0.4, 0.6, 0.8]) {
      const p = positionAt(o, t);
      const v = vel(o, t);
      const r = Math.hypot(p.x, p.y);
      expect(0.5 * (v.x * v.x + v.y * v.y) - GM / r).toBeCloseTo(e0, 4);
      expect(p.x * v.y - p.y * v.x).toBeCloseTo(5, 4);
    }
  });
  it("is closed after one period and matches the vis-viva speed", () => {
    const o = orbitFrom(0.8, 9);
    const p = positionAt(o, o.period);
    expect(p.x).toBeCloseTo(0.8, 8);
    expect(p.y).toBeCloseTo(0, 8);
    const q = positionAt(o, 0.1);
    const v = vel(o, 0.1);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(visViva(Math.hypot(q.x, q.y), o.a), 4);
  });
  it("is unbound at or above escape speed", () => {
    expect(orbitFrom(1, Math.sqrt(2 * GM)).bound).toBe(false);
  });
});
