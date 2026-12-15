import { describe, expect, it } from "vitest";

import { blockWidth, collide, kinetic, momentum, positionsAt } from "./head_on";

describe("collide (head-on, restitution e)", () => {
  it("equal masses with e = 1 swap velocities (textbook result)", () => {
    const r = collide(2, 3, 2, -1, 1);
    expect(r.v1).toBeCloseTo(-1, 12);
    expect(r.v2).toBeCloseTo(3, 12);
  });
  it("e = 0 sticks the blocks together at the centre-of-mass velocity", () => {
    const r = collide(3, 2, 1, -2, 0);
    const vcm = (3 * 2 + 1 * -2) / 4; // 1 m/s
    expect(r.v1).toBeCloseTo(vcm, 12);
    expect(r.v2).toBeCloseTo(vcm, 12);
  });
  it("a heavy block hitting a light one at rest (e = 1): v2' = 2 m1 v / (m1 + m2)", () => {
    const r = collide(4, 2, 1, 0, 1);
    expect(r.v2).toBeCloseTo((2 * 4 * 2) / 5, 12);
    expect(r.v1).toBeCloseTo(((4 - 1) * 2) / 5, 12);
  });
  it("conserves momentum for any e, and kinetic energy exactly when e = 1", () => {
    for (const e of [0, 0.3, 0.8, 1]) {
      const r = collide(1.7, 4.2, 0.6, -1.3, e);
      expect(momentum(1.7, r.v1, 0.6, r.v2)).toBeCloseTo(momentum(1.7, 4.2, 0.6, -1.3), 12);
      if (e === 1) {
        expect(kinetic(1.7, r.v1, 0.6, r.v2)).toBeCloseTo(kinetic(1.7, 4.2, 0.6, -1.3), 10);
      } else {
        expect(kinetic(1.7, r.v1, 0.6, r.v2)).toBeLessThan(kinetic(1.7, 4.2, 0.6, -1.3));
      }
    }
  });
  it("the speed of separation is e times the speed of approach", () => {
    const r = collide(2.2, 5, 0.9, 1, 0.6);
    expect(r.v2 - r.v1).toBeCloseTo(0.6 * (5 - 1), 12);
  });
  it("kinetic energy lost equals (1 - e^2) times the energy in the centre-of-mass frame", () => {
    const m1 = 1.5;
    const m2 = 2.5;
    const v1 = 3;
    const v2 = -1;
    const e = 0.5;
    const r = collide(m1, v1, m2, v2, e);
    const mu = (m1 * m2) / (m1 + m2);
    const lost = kinetic(m1, v1, m2, v2) - kinetic(m1, r.v1, m2, r.v2);
    expect(lost).toBeCloseTo(0.5 * mu * (v1 - v2) ** 2 * (1 - e * e), 12);
  });
});

describe("positionsAt", () => {
  it("blocks touch at the collision time and not before", () => {
    const touch = (blockWidth(1) + blockWidth(1)) / 2;
    const p = positionsAt(1, 3, 2, 1, 0, 6, 1, 0);
    const tc = p.tc as number;
    expect(tc).toBeCloseTo((6 - 2 - touch) / 3, 12);
    const at = positionsAt(1, 3, 2, 1, 0, 6, 1, tc);
    expect(at.x2 - at.x1).toBeCloseTo(touch, 12);
  });
  it("never collides when the blocks are not closing", () => {
    expect(positionsAt(1, 1, 2, 1, 2, 6, 1, 3).tc).toBeNull();
  });
  it("moves at constant velocity after the collision", () => {
    const after = collide(1, 3, 1, 0, 1);
    const a = positionsAt(1, 3, 2, 1, 0, 6, 1, 3);
    const b = positionsAt(1, 3, 2, 1, 0, 6, 1, 4);
    expect(b.x1 - a.x1).toBeCloseTo(after.v1, 12);
    expect(b.x2 - a.x2).toBeCloseTo(after.v2, 12);
  });
});
