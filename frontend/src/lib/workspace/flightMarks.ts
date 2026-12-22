/**
 * The labels on a flight's graphs: the highest point and where it lands, with their values. The
 * values are the ones the response reports; the place along the curve is the nearest sample.
 */
import type { Annotations, Layout, Shape } from "plotly.js";

import { readingText } from "./readings";

const INK = "#64748b";

interface Flight {
  t: readonly number[];
  x: readonly number[];
  y: readonly number[];
  maxHeight: number;
  range: number;
  flightTime: number;
}

/** A dot at (x, y) with its name and value beside it. */
function mark(
  x: number,
  y: number,
  text: string,
  at: { ax: number; ay: number },
): Partial<Annotations> {
  // Arrowhead 6 is Plotly's round end: the dot sits exactly on the point.
  return { x, y, text: `<b>${text}</b>`, ...at, arrowhead: 6, arrowcolor: INK, arrowwidth: 1.2 };
}

const line = (x0: number, y0: number, x1: number, y1: number): Partial<Shape> => ({
  type: "line",
  x0,
  y0,
  x1,
  y1,
  line: { color: INK, width: 1, dash: "dot" },
});

function marks(
  along: readonly number[],
  y: readonly number[],
  end: number,
  [topText, endText]: [string, string],
  maxHeight: number,
): Pick<Layout, "annotations" | "shapes"> {
  const top = y.reduce((best, v, i) => (v > (y[best] as number) ? i : best), 0);
  const annotations = [mark(end, 0, endText, { ax: -86, ay: -15 })];
  const shapes: Partial<Shape>[] = [];
  // A flight that only falls is highest where it starts: there is no peak to mark.
  if (top > 0) {
    annotations.unshift(mark(along[top] as number, maxHeight, topText, { ax: 88, ay: 20 }));
    shapes.push(line(along[top] as number, 0, along[top] as number, maxHeight));
  }
  return { annotations: annotations as Annotations[], shapes: shapes as Shape[] };
}

const say = (label: string, value: number, unit: string) =>
  `${label} ${readingText({ label: "", value, unit })}`;

/** Height against distance: the highest point and the range. */
export const pathMarks = (f: Flight) =>
  marks(
    f.x,
    f.y,
    f.range,
    [say("Maximum height", f.maxHeight, "m"), say("Range", f.range, "m")],
    f.maxHeight,
  );

/** Height against time: the highest point and the time of flight. */
export const heightMarks = (f: Flight) =>
  marks(
    f.t,
    f.y,
    f.flightTime,
    [say("Maximum height", f.maxHeight, "m"), say("Lands at", f.flightTime, "s")],
    f.maxHeight,
  );
