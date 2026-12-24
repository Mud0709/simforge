import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

// The chart library loads, but drawing this figure fails (Plotly throws on some traces).
vi.mock("plotly.js-cartesian-dist-min", () => ({
  default: {
    react: () => {
      throw new TypeError("Cannot read properties of undefined (reading 'makeCalcdata')");
    },
    purge: () => {},
  },
}));

import { PlotlyChart } from "./PlotlyChart";

describe("PlotlyChart drawing failure", () => {
  it("says the chart could not be drawn, not that the connection failed", async () => {
    render(<PlotlyChart data={[]} layout={{}} title="Scatter matrix of x, y" />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The chart “Scatter matrix of x, y” could not be drawn");
    expect(alert).not.toHaveTextContent("connection");
  });
});
