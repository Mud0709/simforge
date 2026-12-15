import { act, render, waitFor } from "@testing-library/react";
import { vi } from "vitest";

const react = vi.fn(() => Promise.resolve());
vi.mock("plotly.js-dist-min", () => ({ default: { react, purge: vi.fn() } }));

import { PlotlyChart } from "./PlotlyChart";

// A controllable prefers-color-scheme query.
let listeners: (() => void)[] = [];
let dark = false;
beforeEach(() => {
  listeners = [];
  dark = false;
  vi.stubGlobal("matchMedia", (q: string) => ({
    media: q,
    get matches() {
      return dark;
    },
    addEventListener: (_: string, f: () => void) => listeners.push(f),
    removeEventListener: vi.fn(),
  }));
  document.documentElement.style.setProperty("--series-1", "#1f5fbf");
  document.documentElement.style.setProperty("--fg", "#15171c");
  react.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.style.removeProperty("--series-1");
  document.documentElement.style.removeProperty("--fg");
});

type Call = [unknown, { line?: { color?: string } }[], { font?: { color?: string } }];
const lastCall = () => react.mock.calls.at(-1) as unknown as Call;

describe("PlotlyChart colours", () => {
  it("hands Plotly resolved colours, never token references", async () => {
    render(
      <PlotlyChart
        data={[{ y: [1, 2], line: { color: "var(--series-1)" } }]}
        layout={{}}
        title="t"
      />,
    );
    await waitFor(() => expect(react).toHaveBeenCalled());
    const [, data, layout] = lastCall();
    expect(data[0]!.line!.color).toBe("#1f5fbf");
    expect(layout.font!.color).toBe("#15171c");
  });

  it("redraws with the new colours when the colour scheme changes", async () => {
    render(
      <PlotlyChart
        data={[{ y: [1, 2], line: { color: "var(--series-1)" } }]}
        layout={{}}
        title="t"
      />,
    );
    await waitFor(() => expect(react).toHaveBeenCalled());
    const before = react.mock.calls.length;
    document.documentElement.style.setProperty("--series-1", "#6ea8fe");
    dark = true;
    act(() => listeners.forEach((f) => f()));
    await waitFor(() => expect(react.mock.calls.length).toBeGreaterThan(before));
    expect(lastCall()[1][0]!.line!.color).toBe("#6ea8fe");
  });
});
