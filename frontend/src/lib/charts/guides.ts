/** Dotted lines from a point to both axes, named as in an exam diagram: P₁ and Q₁. */
import type { Annotations, Layout, Shape } from "plotly.js";

export interface Guide {
  x: number;
  y: number;
  /** The name at the foot, such as "Q₁". */
  foot?: string;
  /** The name at the side, such as "P₁". */
  side?: string;
}

const GREY = "#64748b";
const dotted = { color: GREY, width: 1.2, dash: "dot" } as const;

/**
 * Lines and names for these points of a graph whose axes start at `from` and end near `to`. Of two
 * names that would touch, the first stays.
 */
export function guides(
  points: readonly Guide[],
  to: readonly [number, number],
  from: readonly [number, number] = [0, 0],
): Required<Pick<Layout, "shapes" | "annotations">> {
  const shapes: Partial<Shape>[] = [];
  const annotations: Partial<Annotations>[] = [];
  const [feet, sides]: [number[], number[]] = [[], []];
  const free = (taken: number[], at: number, room: number) => {
    if (taken.some((t) => Math.abs(t - at) < room)) return false;
    taken.push(at);
    return true;
  };
  const name = (text: string): Partial<Annotations> => ({
    text: `<b>${text}</b>`,
    showarrow: false,
    font: { size: 12, color: GREY },
    borderpad: 1,
  });
  for (const { x, y, foot, side } of points) {
    if (!(x >= from[0] && y >= from[1])) continue;
    if (side && free(sides, y, 0.055 * (to[1] - from[1]))) {
      shapes.push({ type: "line", x0: from[0], x1: x, y0: y, y1: y, line: dotted, layer: "below" });
      annotations.push({
        ...name(side),
        xref: "paper",
        x: 0,
        xanchor: "left",
        y,
        yanchor: "bottom",
      });
    }
    if (foot && free(feet, x, 0.05 * (to[0] - from[0]))) {
      shapes.push({ type: "line", x0: x, x1: x, y0: from[1], y1: y, line: dotted, layer: "below" });
      annotations.push({
        ...name(foot),
        x,
        xanchor: "left",
        yref: "paper",
        y: 0,
        yanchor: "bottom",
      });
    }
  }
  return { shapes, annotations };
}
