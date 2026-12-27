/** Names written on the lines of a graph, so nobody has to match colours with the legend. */
import type { Annotations, Layout } from "plotly.js";

import type { ChartSpec } from "./types";

interface Drawn {
  name?: string;
  mode?: string;
  x?: unknown;
  y?: unknown;
  line?: { color?: string };
}
type Spot = readonly [number, number];
const numbers = (v: unknown) => (Array.isArray(v) ? v : []) as number[];

/** The lowest and highest value an axis shows: its fixed range, or that of everything drawn. */
function extent(all: number[], axis: { range?: unknown; rangemode?: string } | undefined): Spot {
  if (Array.isArray(axis?.range)) return axis.range as unknown as Spot;
  if (axis?.rangemode === "tozero") all = [...all, 0];
  const [low, high] = [Math.min(...all), Math.max(...all)];
  // Everything on one level sits in the middle of the axis.
  return low === high ? [low - 1, high + 1] : [low, high];
}

/** Points along a line, evenly spread over the part of the graph it crosses. */
function along(xs: number[], ys: number[], n = 24): Spot[] {
  const spots: Spot[] = [];
  const parts = xs.length - 1;
  for (let k = 1; k < n; k++) {
    const at = (parts * k) / n;
    const i = Math.min(parts - 1, Math.floor(at));
    const f = at - i;
    spots.push([xs[i]! + (xs[i + 1]! - xs[i]!) * f, ys[i]! + (ys[i + 1]! - ys[i]!) * f]);
  }
  return spots;
}

/**
 * The chart's layout with a name on each line in `names`. Each goes at the point of its line that
 * is furthest from the names already placed, from the other named lines and from the marked points.
 */
export function named({
  data,
  layout,
  names,
}: Pick<ChartSpec, "data" | "layout" | "names">): Partial<Layout> {
  if (!names) return layout;
  // A name on a logarithmic axis is placed by the power of ten.
  const log = layout.xaxis?.type === "log";
  const drawn = (data as Drawn[]).map((t) =>
    log ? { ...t, x: numbers(t.x).map((v) => Math.log10(v)) } : t,
  );
  const [x0, x1] = extent(
    drawn.flatMap((t) => numbers(t.x)),
    layout.xaxis,
  );
  const [y0, y1] = extent(
    drawn.flatMap((t) => numbers(t.y)),
    layout.yaxis,
  );
  const [wide, tall] = [x1 - x0 || 1, y1 - y0 || 1];
  // Distances in label sizes: on a phone a name is about a seventh of the graph wide.
  const gap = (a: Spot, b: Spot) =>
    Math.hypot((a[0] - b[0]) / (0.14 * wide), (a[1] - b[1]) / (0.08 * tall));
  // An axis that starts at the lowest line, not at a chosen number, has some room under it.
  const { range, rangemode } = layout.yaxis ?? {};
  const floor = y0 + (range || rangemode === "tozero" ? 0.05 : -0.01) * tall;
  /** Whether a name of this many letters fits on the graph here, clear of the axis. */
  const inside = ([x, y]: Spot, letters: number) => {
    const half = (0.02 + 0.017 * letters) * wide;
    return x > x0 + half && x < x1 - half && y > floor && y < y1 - 0.02 * tall;
  };

  const lines = drawn.filter((t) => t.name !== undefined && names[t.name] !== undefined);
  const paths = lines.map((t) =>
    along(numbers(t.x), numbers(t.y)).filter((p) => inside(p, names[t.name!]!.length)),
  );
  const taken: Spot[] = drawn
    .filter((t) => t.mode === "markers")
    // A marked point can have a letter above or below it.
    .flatMap((t) =>
      numbers(t.x).flatMap((x, i): Spot[] =>
        [-0.1, 0, 0.1].map((d) => [x, numbers(t.y)[i]! + d * tall]),
      ),
    );
  const labels = lines.flatMap((t, i): Partial<Annotations>[] => {
    const others = paths.filter((_, j) => j !== i).flat();
    const room = (p: Spot) =>
      Math.min(2, ...taken.map((q) => gap(p, q))) +
      0.5 * Math.min(1.2, ...others.map((q) => gap(p, q)));
    const best = paths[i]!.reduce<Spot | null>((a, b) => (a && room(a) >= room(b) ? a : b), null);
    if (!best) return [];
    taken.push(best);
    return [
      {
        text: `<b>${names[t.name!]}</b>`,
        x: best[0],
        y: best[1],
        showarrow: false,
        font: { size: 13, color: t.line?.color },
        bgcolor: "var(--surface)",
        borderpad: 1,
      },
    ];
  });
  return { ...layout, annotations: [...(layout.annotations ?? []), ...labels] };
}
