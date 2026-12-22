/**
 * The bold dots on a flight's graphs: where it starts, its highest point and where it lands.
 * They carry no text (the picture above names them); hovering one says what it is. Heights and
 * distances are the ones the response reports, not read off the curve.
 */
import type { Data } from "plotly.js";

import { INK } from "@/lib/charts/ink";

interface Flight {
  t: readonly number[];
  x: readonly number[];
  y: readonly number[];
  maxHeight: number;
  range: number;
  flightTime: number;
}

function dots(along: readonly number[], end: number, f: Flight): Data {
  const top = f.y.reduce((best, v, i) => (v > (f.y[best] as number) ? i : best), 0);
  const points = [
    { x: along[0] as number, y: f.y[0] as number, name: "Start" },
    // A flight that only falls is highest where it starts: that dot is already there.
    ...(top > 0 ? [{ x: along[top] as number, y: f.maxHeight, name: "Highest point" }] : []),
    { x: end, y: 0, name: "Landing" },
  ];
  return {
    x: points.map((p) => p.x),
    y: points.map((p) => p.y),
    text: points.map((p) => p.name),
    name: "Start, highest point and landing",
    type: "scatter",
    mode: "markers",
    marker: { color: INK, size: 13 },
    hovertemplate: "%{text}: (%{x:.4g}, %{y:.4g})<extra></extra>",
    showlegend: false,
    cliponaxis: false,
  };
}

/** For height against distance. */
export const pathMarks = (f: Flight): Data => dots(f.x, f.range, f);

/** For height against time. */
export const heightMarks = (f: Flight): Data => dots(f.t, f.flightTime, f);
