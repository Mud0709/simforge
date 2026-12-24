import type { Data } from "plotly.js";
import { describe, expect, it } from "vitest";

import { slideFrame, slidesOf } from "./slide";

const line = (name: string, x: number[], y: number[]): Data => ({ name, mode: "lines", x, y });
const now = [line("Demand", [1300, 0], [0, 26]), line("Supply", [0, 1000], [2, 12])];

describe("slidesOf", () => {
  it("starts a line where the page says it was", () => {
    const slides = slidesOf(now, { Demand: { x: [1000, 0], y: [0, 20] } }, null);
    expect([...slides.keys()]).toEqual([0]);
  });

  it("otherwise starts it where the last run drew it", () => {
    const before = [line("Supply", [0, 1000], [4, 14]), line("Demand", [1300, 0], [0, 26])];
    expect(slidesOf(now, {}, before)).toEqual(new Map([[1, { x: [0, 1000], y: [4, 14] }]]));
  });

  it("leaves out lines that did not move, changed shape, or are dots", () => {
    expect(slidesOf(now, {}, now).size).toBe(0);
    expect(slidesOf(now, { Demand: { x: [1], y: [2] } }, null).size).toBe(0);
    const dots = [{ name: "Equilibrium", mode: "markers", x: [1], y: [1] } as Data];
    expect(slidesOf(dots, { Equilibrium: { x: [0], y: [0] } }, null).size).toBe(0);
  });
});

describe("slideFrame", () => {
  const slides = slidesOf(now, { Demand: { x: [1000, 0], y: [0, 20] } }, null);

  it("begins at the start, only ever goes forwards, and ends on the run's own numbers", () => {
    const x = (p: number) => (slideFrame(now, slides, p)[0] as { x: number[] }).x[0]!;
    expect(x(0)).toBe(1000);
    expect(slideFrame(now, slides, 1)).toBe(now);
    const steps = [0, 0.2, 0.4, 0.6, 0.8, 1].map(x);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(steps.at(-1)).toBe(1300);
  });

  it("keeps every other line where it is", () => {
    expect(slideFrame(now, slides, 0.5)[1]).toBe(now[1]);
  });
});
