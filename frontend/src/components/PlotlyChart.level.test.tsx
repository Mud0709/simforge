import { render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";

const react = vi.hoisted(() => vi.fn());
vi.mock("plotly.js-cartesian-dist-min", () => ({
  default: { react, relayout: vi.fn(), purge: vi.fn() },
}));

import { PlotlyChart } from "./PlotlyChart";

describe("a value that only rounding moves", () => {
  it("is drawn on an axis around it, and described as level", async () => {
    const y = [300, 299.99999999999949, 300.00000000000006];
    render(
      <PlotlyChart data={[{ x: [1, 2, 3], y, name: "Gas" }]} layout={{}} title="Temperature" />,
    );
    await waitFor(() => expect(react).toHaveBeenCalled());
    const { range } = react.mock.calls.at(-1)![2].yaxis;
    expect(range[0]).toBeCloseTo(285, 6);
    expect(range[1]).toBeCloseTo(315, 6);
    expect(screen.getByText(/Gas: level at 300/)).toBeInTheDocument();
  });
});
