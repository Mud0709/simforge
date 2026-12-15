import { describe, expect, it } from "vitest";

import {
  type Launch,
  apexTime,
  at,
  energyShares,
  flightTime,
  summary,
  terminalSpeed,
} from "./flight";

const base: Launch = { speed: 20, angleDeg: 45, height: 0, mass: 1, drag: 0, gravity: 9.80665 };

describe("projectile with linear drag, closed form", () => {
  it("vacuum, level ground: range v^2 sin(2 theta)/g and time 2 v sin(theta)/g (textbook)", () => {
    const s = summary(base);
    expect(s.range).toBeCloseTo((20 * 20) / 9.80665, 9);
    expect(s.time).toBeCloseTo((2 * 20 * Math.sin(Math.PI / 4)) / 9.80665, 9);
    expect(s.apex).toBeCloseTo((20 * 20 * 0.5) / (2 * 9.80665), 9);
    expect(s.impactSpeed).toBeCloseTo(20, 9);
  });

  it("vacuum from a height: time from the quadratic formula", () => {
    const p = { ...base, height: 10, angleDeg: 30 };
    const vy = 20 * Math.sin(Math.PI / 6);
    const t = (vy + Math.sqrt(vy * vy + 2 * 9.80665 * 10)) / 9.80665;
    expect(flightTime(p)).toBeCloseTo(t, 9);
  });

  it("a tiny drag is continuous with no drag (relative 1e-6)", () => {
    const a = summary(base).range;
    const b = summary({ ...base, drag: 1e-9 }).range;
    expect(Math.abs(a - b) / a).toBeLessThan(1e-6);
  });

  it("agrees with an independent RK4 integration of the equations of motion (b = 0.3, m = 1)", () => {
    const p = { ...base, drag: 0.3 };
    const k = 0.3;
    const g = p.gravity;
    let x = 0,
      y = 0,
      vx = 20 * Math.cos(Math.PI / 4),
      vy = 20 * Math.sin(Math.PI / 4);
    const h = 1e-3;
    const f = (vx: number, vy: number) => [vx, vy, -k * vx, -g - k * vy];
    for (let i = 0; i < 1500; i++) {
      const k1 = f(vx, vy);
      const k2 = f(vx + (h / 2) * k1[2]!, vy + (h / 2) * k1[3]!);
      const k3 = f(vx + (h / 2) * k2[2]!, vy + (h / 2) * k2[3]!);
      const k4 = f(vx + h * k3[2]!, vy + h * k3[3]!);
      x += (h / 6) * (k1[0]! + 2 * k2[0]! + 2 * k3[0]! + k4[0]!);
      y += (h / 6) * (k1[1]! + 2 * k2[1]! + 2 * k3[1]! + k4[1]!);
      vx += (h / 6) * (k1[2]! + 2 * k2[2]! + 2 * k3[2]! + k4[2]!);
      vy += (h / 6) * (k1[3]! + 2 * k2[3]! + 2 * k3[3]! + k4[3]!);
    }
    const e = at(p, 1.5);
    // RK4 global error ~ h^4 scale (1e-12 per unit); 1e-9 is generous.
    expect(e.x).toBeCloseTo(x, 9);
    expect(e.y).toBeCloseTo(y, 9);
    expect(e.vx).toBeCloseTo(vx, 9);
    expect(e.vy).toBeCloseTo(vy, 9);
  });

  it("drag shortens the range, and the speed approaches m g / b falling", () => {
    expect(summary({ ...base, drag: 0.5 }).range).toBeLessThan(summary(base).range);
    const p = { ...base, drag: 2, mass: 1, angleDeg: 90, height: 1e6 };
    expect(Math.abs(at(p, 30).vy)).toBeCloseTo(terminalSpeed(p), 4);
  });

  it("the apex is where the vertical velocity is zero", () => {
    const p = { ...base, drag: 0.4 };
    expect(at(p, apexTime(p)).vy).toBeCloseTo(0, 9);
  });

  it("energy shares sum to 1 and heat is 0 with no drag", () => {
    const e = energyShares(base, 0.9);
    expect(e.kinetic + e.potential + e.heat).toBeCloseTo(1, 12);
    expect(e.heat).toBeCloseTo(0, 12);
    expect(energyShares({ ...base, drag: 1 }, 2).heat).toBeGreaterThan(0.05);
  });

  it("level launch from the ground has no flight", () => {
    expect(flightTime({ ...base, angleDeg: 0 })).toBe(0);
  });
});
