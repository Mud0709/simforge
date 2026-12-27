import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { readSetup } from "@/lib/share/setup";
import { type Measurement, graphPath, measurementOf, pointOf, takeReadings, withRow } from ".";

const starting = (model: string) =>
  (
    JSON.parse(readFileSync(`public/starting/${model}.json`, "utf8")) as {
      response: ModelResponse;
    }
  ).response;

/** A repeatable source of random numbers (mulberry32), so the statistics below can't flicker. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const G = 9.81;
/** A pendulum swinging a little: T = 2π√(L/g), written here and not taken from the model. */
const small = (length: number): Measurement => ({
  ...measurementOf(starting("physics.pendulum"))!,
  setting: { name: "length", label: "Length", unit: "m", value: length },
  truth: 10 * 2 * Math.PI * Math.sqrt(length / G),
});
const spring = measurementOf(starting("physics.foundations.springs"))!;

const gradient = (points: readonly { x: number; y: number }[]) => {
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const [mx, my] = [mean(points.map((p) => p.x)), mean(points.map((p) => p.y))];
  const over = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
  return over / points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
};

describe("measure it, then graph it", () => {
  it("is offered where there is something to measure, and nowhere else", () => {
    expect(measurementOf(starting("physics.pendulum"))!.setting.value).toBe(1);
    expect(spring.truth).toBeCloseTo((100 * 0.5 * G) / 50, 10); // x = mg/k, in cm
    expect(measurementOf(starting("physics.foundations.shm"))).toBeNull(); // opens on a spring
    expect(measurementOf(starting("physics.projectile"))).toBeNull();
  });

  it("scatters readings around the truth by what the page says", () => {
    const m = small(1);
    const random = seeded(1);
    const all = Array.from({ length: 2000 }, () => takeReadings(m, random)).flat();
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    const sd = Math.sqrt(all.reduce((s, v) => s + (v - mean) ** 2, 0) / all.length);
    // 10,000 readings: the mean's own error is 0.001 s and the spread's 0.0007 s; five of each.
    expect(Math.abs(mean - m.truth)).toBeLessThan(0.005);
    expect(Math.abs(sd - 0.1)).toBeLessThan(0.0036);
  });

  it("shows no more digits than the instrument has", () => {
    for (const v of takeReadings(spring, seeded(2))) expect(v).toBe(Number(v.toFixed(1)));
  });

  it("turns a row into T² with half the range as its uncertainty", () => {
    const row = { setting: 1, readings: [20, 20.1, 20.2, 19.8, 19.9] };
    // Mean 20.0 s, half range 0.2 s: T = 2.00 ± 0.02 s, so T² = 4.00 and 2TΔT = 0.08.
    expect(pointOf(small(1), row)).toEqual({ x: 1, y: 4, delta_y: 0.08 });
    // Five equal readings still can't be surer than one step of the stopwatch.
    expect(pointOf(small(1), { setting: 1, readings: [20, 20, 20, 20, 20] }).delta_y).toBe(0.004);
  });

  it("gives g back from the gradient", () => {
    const random = seeded(3);
    const points = [0.2, 0.4, 0.6, 0.8, 1, 1.2].map((l) =>
      pointOf(small(l), { setting: l, readings: takeReadings(small(l), random) }),
    );
    expect(Math.abs((4 * Math.PI ** 2) / gradient(points) - G)).toBeLessThan(0.3);
  });

  it("keeps the rows in order and measures a setting once", () => {
    const row = (setting: number, v = 1) => ({ setting, readings: [v] });
    const rows = withRow(withRow(withRow([], row(2)), row(1)), row(2, 5));
    expect(rows).toEqual([row(1), row(2, 5)]);
  });

  it("sends the points to the graph page", () => {
    const rows = [0.5, 1, 1.5].map((setting) => ({ setting, readings: [setting * 10] }));
    const path = graphPath(spring, rows)!;
    expect(path).toMatch(/^\/foundations\/physics\/graphing\?setup=/);
    const { inputs } = readSetup(path.split("setup=")[1]!)!;
    expect(inputs.points).toEqual(rows.map((row) => pointOf(spring, row)));
  });
});
