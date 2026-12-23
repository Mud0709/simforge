import type { Data } from "plotly.js";

import { describeChart } from "./describe";

const axes = { xaxis: { title: { text: "Time (s)" } }, yaxis: { title: { text: "Height (m)" } } };

describe("describeChart", () => {
  it("names the axes and says where a line starts, ends, and turns", () => {
    const ball = { x: [0, 1, 2], y: [0, 5, 1], name: "Ball", mode: "lines" } as Data;
    expect(describeChart([ball], axes)).toBe(
      "Across: Time (s). Up: Height (m). " +
        "Ball: starts at 0, ends at 1; lowest 0 at 0, highest 5 at 1.",
    );
  });

  it("calls a constant line level instead of giving it a highest point", () => {
    const energy = { x: [0, 1, 2], y: [4, 4, 4], name: "Total energy", mode: "lines" } as Data;
    expect(describeChart([energy], {})).toBe("Total energy: level at 4, from 0 to 2.");
  });

  it("reads out a few bars, and only the range of many points", () => {
    const bars = { type: "bar", x: ["Before", "After"], y: [2, 3], name: "Momentum" } as Data;
    expect(describeChart([bars], {})).toBe("Momentum, bars: Before, 2; After, 3.");
    const dots = { x: [1, 2, 3], y: [9, 7, 8], name: "Measured", mode: "markers" } as Data;
    expect(describeChart([dots], {})).toBe("Measured: 3 points, lowest 7 at 2, highest 9 at 1.");
  });

  it("skips gaps without shifting the points after them", () => {
    const gappy = { x: [0, 1, 2], y: [null, 6, 8], name: "Mean", mode: "lines" } as Data;
    expect(describeChart([gappy], {})).toBe("Mean: starts at 6, ends at 8.");
  });

  it("leaves out hidden traces and drawing aids, and Plotly's own tags", () => {
    const data = [
      { x: [0, 1], y: [0, 1], name: "Off", visible: "legendonly" },
      { x: [0, 1], y: [0, 1], name: "Dots", hoverinfo: "skip" },
      { x: [0, 1], y: [2, 3], name: "v<sub>x</sub>", mode: "lines" },
    ] as Data[];
    expect(describeChart(data, {})).toBe("vx: starts at 2, ends at 3.");
  });

  it("stops after eight lines and says how many are left", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ x: [0, 1], y: [i, i + 1] }) as Data);
    const text = describeChart(many, {});
    expect(text).toContain("Series 8:");
    expect(text).not.toContain("Series 9:");
    expect(text).toMatch(/And 2 more\.$/);
  });
});
