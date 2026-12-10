import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

// The chart library fails to load (offline, or a chunk from an older deployment).
vi.mock("plotly.js-dist-min", () => {
  throw new Error("chunk load failed");
});

import { hiddenOnLogAxes, PlotlyChart } from "./PlotlyChart";

describe("PlotlyChart", () => {
  it("says so when the chart library cannot be loaded, instead of an empty box", async () => {
    render(<PlotlyChart data={[]} layout={{}} title="Range against angle" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The chart “Range against angle” could not be loaded",
    );
    expect(screen.getByRole("img", { name: "Range against angle" })).toBeInTheDocument();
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
