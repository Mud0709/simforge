import type { Data } from "plotly.js";

/** Stands in for `PlotlyChart` in jsdom. A slide that names no line of the graph would never play. */
export function ChartStub({
  title,
  data,
  slide = {},
}: {
  title: string;
  data: Data[];
  slide?: Record<string, unknown>;
}) {
  const names = data.map((t) => (t as { name?: string }).name);
  const lost = Object.keys(slide).filter((k) => !names.includes(k));
  if (lost.length) throw new Error(`${title}: no line called ${lost.join(", ")}`);
  return <div role="img" aria-label={title} />;
}
