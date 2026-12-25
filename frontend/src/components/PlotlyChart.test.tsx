import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { render, screen } from "@testing-library/react";
import type { Data } from "plotly.js";
import { vi } from "vitest";

// The chart library fails to load (offline, or a chunk from an older deployment).
vi.mock("plotly.js-cartesian-dist-min", () => {
  throw new Error("chunk load failed");
});

import { INK } from "@/lib/charts/ink";
import { hiddenOnLogAxes, inkTraces, levelRange, PlotlyChart, wrapName } from "./PlotlyChart";

describe("levelRange", () => {
  const line = (...y: number[]) => [{ y }] as Data[];
  it("shows a value that only rounding moves as a level line", () => {
    // The last digits of a temperature held at 300 K.
    const [low, high] = levelRange(line(300, 299.99999999999949, 300.00000000000006))!;
    expect(low).toBeCloseTo(285, 6);
    expect(high).toBeCloseTo(315, 6);
    expect(levelRange(line(-2, -2 - 1e-15))![0]).toBeCloseTo(-2.1, 9);
  });
  it("leaves every real change, and an axis with its own range, alone", () => {
    expect(levelRange(line(300, 300.001))).toBeNull();
    expect(levelRange(line(1e-16, -1e-16))).toBeNull(); // an error near 0 is what is measured
    expect(levelRange(line(300, 300))).toBeNull(); // Plotly already does this well
    expect(levelRange([])).toBeNull();
    const wobble = line(300, 299.99999999999949);
    expect(levelRange(wobble, { range: [0, 1] })).toBeNull();
    expect(levelRange(wobble, { type: "log" })).toBeNull();
    expect(levelRange([{ ...wobble[0], type: "bar" } as Data])).toBeNull();
  });
});

describe("PlotlyChart", () => {
  it("says so when the chart library cannot be loaded, instead of an empty box", async () => {
    render(<PlotlyChart data={[]} layout={{}} title="Range against angle" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The chart “Range against angle” could not be loaded",
    );
    expect(screen.getByRole("figure", { name: "Range against angle" })).toBeInTheDocument();
  });
});

describe("hiddenOnLogAxes", () => {
  it("counts zero and negative values only on log axes", () => {
    const data = [
      { x: [0.1, 0.01], y: [1e-3, 0] },
      { x: [0.1, 0.01], y: [-1, 2] },
    ];
    expect(hiddenOnLogAxes(data, { yaxis: { type: "log" } })).toBe(2);
    expect(hiddenOnLogAxes(data, { xaxis: { type: "log" } })).toBe(0);
    expect(hiddenOnLogAxes(data, {})).toBe(0);
  });

  it("is said under the chart", async () => {
    render(
      <PlotlyChart
        data={[{ x: [1, 2], y: [0, 1e-3] }]}
        layout={{ yaxis: { type: "log" } }}
        title="Error"
      />,
    );
    expect(screen.getByTestId("log-hidden")).toHaveTextContent("1 value of 0 or below");
    await screen.findByRole("alert"); // the mocked library still fails to load
  });
});

describe("inkTraces", () => {
  it("draws ink in the theme's text colour and leaves every other colour", () => {
    const data = [
      { x: [1], y: [1], line: { color: INK, width: 2 } },
      { x: [1], y: [1], marker: { color: INK }, error_y: { type: "data", array: [1], color: INK } },
      { x: [1], y: [1], line: { color: "#2563eb" } },
    ] as Data[];
    expect(inkTraces(data, "#e6e8ec")).toEqual([
      { x: [1], y: [1], line: { color: "#e6e8ec", width: 2 } },
      {
        x: [1],
        y: [1],
        marker: { color: "#e6e8ec" },
        error_y: { type: "data", array: [1], color: "#e6e8ec" },
      },
      { x: [1], y: [1], line: { color: "#2563eb" } },
    ]);
  });
});

/** WCAG relative luminance of "#rrggbb". */
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("colours written in the components", () => {
  it("stay visible on the dark theme's panel (black data uses INK)", () => {
    const panel = luminance("#171a21"); // --surface in the dark theme (globals.css)
    // The overfitting heat map writes its best-setting star on a white box of its own.
    // The orbit scenes paint their own night sky.
    const allowed = new Set([
      "OverfitLab.tsx #111111",
      "PlotlyChart.tsx #1a1d24",
      "animation/OrbitScene.tsx #0d1220",
      "animation/OrbitRaceScene.tsx #0d1220",
      "animation/FigureEightScene.tsx #0d1220",
      // Written on the ice and steam blocks, which are pale in both themes.
      "foundations/HeatingScene.tsx #0f172a",
      // An unlit screen: the fringes are light on it, in both themes.
      "foundations/InterferenceScene.tsx #10131a",
      // The dark ends of a spectrum, in the ultraviolet and infrared, and its unlit background.
      "foundations/LevelsScene.tsx #3b0764",
      "foundations/LevelsScene.tsx #450a0a",
      "foundations/LevelsScene.tsx #0b1020",
      // Its own night sky, and the frame of the picture on it.
      "foundations/StarScene.tsx #0b1020",
      "foundations/StarScene.tsx #111a33",
      "foundations/StarScene.tsx #334155",
      "foundations/RelativityScene.tsx #0b1020",
    ]);
    const dir = path.resolve(__dirname);
    const faint = (readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))
      // The launcher paints its own sky and ground, so its ink never meets the dark panel.
      .filter((f) => !f.endsWith("LaunchStage.tsx"))
      .flatMap((f) =>
        [...readFileSync(path.join(dir, f), "utf8").matchAll(/"(#[0-9a-f]{6})"/gi)]
          .map((m) => m[1] as string)
          // Contrast (L1 + 0.05)/(L2 + 0.05). 2 separates near-black (about 1) from the palette's
          // darkest blue (2.6); it is a guard against invisible data, not WCAG's 3:1 for graphics.
          .filter((c) => (luminance(c) + 0.05) / (panel + 0.05) < 2)
          .map((c) => `${f} ${c}`),
      )
      .filter((x) => !allowed.has(x));
    expect(faint).toEqual([]);
  });
});

describe("axis names", () => {
  it("leaves a name that fits on one line", () => {
    expect(wrapName("Time (s)", 8)).toBe("Time (s)");
  });

  it("breaks a long name at spaces into the fewest lines, evenly", () => {
    expect(wrapName("Capital per effective worker", 24)).toBe("Capital per<br>effective worker");
    expect(wrapName("Displacement x (m)", 14)).toBe("Displacement<br>x (m)");
  });

  it("never breaks a word, however short the axis", () => {
    expect(wrapName("Consumption now", 4)).toBe("Consumption<br>now");
  });

  it("are words: no graph names an axis by a symbol alone", () => {
    const dir = path.resolve(__dirname);
    const bare = (readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))
      // Its x and y are the reader's own data, which has no other name.
      .filter((f) => !f.endsWith("GraphingResults.tsx"))
      .flatMap((f) =>
        [
          ...readFileSync(path.join(dir, f), "utf8").matchAll(
            /axis\d?: \{\s*title: \{ text: "([^"]+)"/g,
          ),
        ].map((m) => `${f}: ${m[1]}`),
      );
    expect(bare.length).toBeGreaterThan(50); // the search still finds the graphs
    expect(bare.filter((s) => !/: (%|\S*\p{L}{3,})/u.test(s))).toEqual([]);
  });
});
