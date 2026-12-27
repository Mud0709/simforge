import { render, waitFor } from "@testing-library/react";
import type { Data } from "plotly.js";
import { expect, it, vi } from "vitest";

const { react } = vi.hoisted(() => ({ react: vi.fn(() => Promise.resolve()) }));
vi.mock("plotly.js-cartesian-dist-min", () => ({
  default: { react, relayout: () => Promise.resolve(), purge: () => {} },
}));

import { PlotlyChart } from "./PlotlyChart";

// Plotly rebuilds a graph from nothing when its settings changed, and compares functions by
// identity: a new object for every draw froze a page with a grid of graphs.
it("draws every time with the very same settings object", async () => {
  const line = (y: number) => [{ x: [0, 1], y: [0, y] }] as Data[];
  const { rerender } = render(<PlotlyChart data={line(1)} layout={{}} title="Height" />);
  await waitFor(() => expect(react).toHaveBeenCalled());
  const first = react.mock.calls.length;
  rerender(<PlotlyChart data={line(2)} layout={{}} title="Height" />);
  await waitFor(() => expect(react.mock.calls.length).toBeGreaterThan(first));
  const settings = (react.mock.calls as unknown[][]).map((call) => call[3]);
  expect(new Set(settings).size).toBe(1);
});
