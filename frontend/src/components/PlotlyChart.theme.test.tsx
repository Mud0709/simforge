import { act, render, waitFor } from "@testing-library/react";
import { vi } from "vitest";

import { INK } from "@/lib/charts/ink";
import { PlotlyChart } from "./PlotlyChart";

const react = vi.hoisted(() => vi.fn());
vi.mock("plotly.js-cartesian-dist-min", () => ({ default: { react, purge: () => {} } }));

afterEach(() => {
  delete document.documentElement.dataset.theme;
  document.documentElement.removeAttribute("style");
});

it("hands Plotly the theme's colour for ink, again after the theme changes", async () => {
  const colour = (call: number) => react.mock.calls[call]?.[1][0].line.color;
  const data = [{ x: [1], y: [1], line: { color: INK } }];
  const layout = {};
  document.documentElement.style.setProperty("--fg", "#1a1d24");
  render(<PlotlyChart data={data} layout={layout} title="Ink" />);
  await waitFor(() => expect(colour(0)).toBe("#1a1d24"));
  document.documentElement.style.setProperty("--fg", "#e6e8ec");
  act(() => void (document.documentElement.dataset.theme = "dark"));
  await waitFor(() => expect(colour(1)).toBe("#e6e8ec"));
});
