import { describe, expect, it } from "vitest";

import { guides } from "./guides";

const texts = (g: ReturnType<typeof guides>) => g.annotations.map((a) => a.text);

describe("guides", () => {
  it("draws a line to each axis and names it at the axis", () => {
    const g = guides([{ x: 40, y: 6, side: "P₁", foot: "Q₁" }], [100, 10]);
    expect(g.shapes.map((s) => [s.x0, s.y0, s.x1, s.y1])).toEqual([
      [0, 6, 40, 6],
      [40, 0, 40, 6],
    ]);
    expect(texts(g)).toEqual(["<b>P₁</b>", "<b>Q₁</b>"]);
  });

  it("keeps the first of two names that would touch, and leaves out what is off the graph", () => {
    const near = [
      { x: 40, y: 6, side: "P₁", foot: "Q₁" },
      { x: 60, y: 6.1, side: "P₂", foot: "Q₂" },
    ];
    expect(texts(guides(near, [100, 10]))).toEqual(["<b>P₁</b>", "<b>Q₁</b>", "<b>Q₂</b>"]);
    expect(texts(guides([{ x: 5, y: 6, side: "P" }], [100, 10], [20, 0]))).toEqual([]);
  });
});
