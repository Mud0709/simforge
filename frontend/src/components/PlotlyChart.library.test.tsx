import { render, waitFor } from "@testing-library/react";
import type { Data } from "plotly.js";
import { vi } from "vitest";

const { flat, whole } = vi.hoisted(() => ({
  flat: { react: vi.fn(), relayout: vi.fn(), purge: vi.fn() },
  whole: { react: vi.fn(), relayout: vi.fn(), purge: vi.fn() },
}));
vi.mock("plotly.js-cartesian-dist-min", () => ({ default: flat }));
vi.mock("plotly.js-dist-min", () => ({ default: whole }));

import { PlotlyChart } from "./PlotlyChart";

const points = (type: "scatter" | "scattergl"): Data[] => [{ type, x: [0, 1], y: [0, 1] }];
const layout = {};

describe("the chart library", () => {
  it("is the small one, until a chart needs WebGL, and only one ever owns a graph", async () => {
    const { rerender, unmount } = render(
      <PlotlyChart data={points("scatter")} layout={layout} title="Points" />,
    );
    await waitFor(() => expect(flat.react).toHaveBeenCalled());
    expect(whole.react).not.toHaveBeenCalled();

    rerender(<PlotlyChart data={points("scattergl")} layout={layout} title="Points" />);
    await waitFor(() => expect(whole.react).toHaveBeenCalled());
    expect(flat.purge).toHaveBeenCalledTimes(1);

    unmount();
    expect(whole.purge).toHaveBeenCalledTimes(1);
    expect(flat.purge).toHaveBeenCalledTimes(1);
  });
});
