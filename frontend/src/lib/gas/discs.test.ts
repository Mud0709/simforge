import { describe, expect, it } from "vitest";

import {
  idealPressure,
  kineticEnergy,
  makeGas,
  measuredPressure,
  mulberry32,
  setTemperature,
  speedDensity,
  step,
  temperature,
} from "./discs";

describe("hard-disc gas", () => {
  it("conserves kinetic energy (elastic disc and wall collisions) and starts at the set temperature", () => {
    const g = makeGas(40, 20, 20, 0.3, 1.5, mulberry32(1));
    expect(temperature(g)).toBeCloseTo(1.5, 12);
    const k0 = kineticEnergy(g);
    for (let i = 0; i < 20000; i++) step(g, 0.005);
    expect(kineticEnergy(g)).toBeCloseTo(k0, 8);
  });
  it("conserves momentum in disc-disc collisions (no walls reached in a short run)", () => {
    const g = makeGas(2, 100, 100, 0.5, 1, mulberry32(2));
    g.x[0] = 50;
    g.y[0] = 50;
    g.x[1] = 51.5;
    g.y[1] = 50.2;
    g.vx[0] = 1;
    g.vy[0] = 0;
    g.vx[1] = -1;
    g.vy[1] = 0.2;
    const px = g.vx[0]! + g.vx[1]!;
    const py = g.vy[0]! + g.vy[1]!;
    for (let i = 0; i < 400; i++) step(g, 0.005);
    expect(g.vx[0]! + g.vx[1]!).toBeCloseTo(px, 12);
    expect(g.vy[0]! + g.vy[1]!).toBeCloseTo(py, 12);
    expect(g.vx[0]).not.toBeCloseTo(1, 3); // they did collide
  });
  it("measured wall pressure matches the 2D ideal-gas law within 4% at low density (empirical)", () => {
    const n = 30;
    const g = makeGas(n, 40, 25, 0.2, 1, mulberry32(7));
    for (let i = 0; i < 20000; i++) step(g, 0.01); // let it settle
    g.impulse = 0;
    const t0 = g.time;
    for (let i = 0; i < 100000; i++) step(g, 0.01);
    const p = measuredPressure(g, g.impulse, g.time - t0);
    const ideal = idealPressure(n, temperature(g), 40, 25);
    expect(Math.abs(p / ideal - 1)).toBeLessThan(0.04);
  });
  it("halving the box area doubles the pressure (Boyle's law, within 8%, empirical)", () => {
    const run = (lx: number) => {
      const g = makeGas(30, lx, 20, 0.2, 1, mulberry32(11));
      for (let i = 0; i < 20000; i++) step(g, 0.01);
      g.impulse = 0;
      const t0 = g.time;
      for (let i = 0; i < 80000; i++) step(g, 0.01);
      return measuredPressure(g, g.impulse, g.time - t0);
    };
    expect(run(20) / run(40)).toBeGreaterThan(2 * 0.92);
    expect(run(20) / run(40)).toBeLessThan(2 * 1.08);
  });
  it("after many collisions the mean speed approaches sqrt(pi T / 2) of the equilibrium law", () => {
    const g = makeGas(60, 25, 25, 0.3, 1, mulberry32(5));
    for (let i = 0; i < 40000; i++) step(g, 0.01);
    let mean = 0;
    for (let i = 0; i < g.n; i++) mean += Math.hypot(g.vx[i]!, g.vy[i]!);
    mean /= g.n;
    // 60 discs: the sample mean fluctuates by about 8%
    expect(Math.abs(mean / Math.sqrt((Math.PI * temperature(g)) / 2) - 1)).toBeLessThan(0.15);
  });
  it("setTemperature rescales velocities to the requested temperature", () => {
    const g = makeGas(20, 20, 20, 0.3, 1, mulberry32(3));
    setTemperature(g, 4);
    expect(temperature(g)).toBeCloseTo(4, 12);
  });
  it("the speed density integrates to 1 and has mean sqrt(pi T / 2)", () => {
    const T = 2;
    let area = 0;
    let mean = 0;
    const dv = 1e-3;
    for (let v = dv / 2; v < 30; v += dv) {
      area += speedDensity(v, T) * dv;
      mean += v * speedDensity(v, T) * dv;
    }
    expect(area).toBeCloseTo(1, 5);
    expect(mean).toBeCloseTo(Math.sqrt((Math.PI * T) / 2), 5);
  });
});
