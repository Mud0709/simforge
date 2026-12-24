/**
 * A graph in words, for someone who listens to the page instead of looking at it: what each axis
 * shows, then for every line where it starts, where it ends and how far it goes. It only reads
 * the numbers already drawn, rounded to three figures; the full table is one download away.
 */
import type { Data, Layout } from "plotly.js";

import { formatSig } from "@/lib/format";

type Trace = {
  type?: string;
  name?: string;
  showlegend?: boolean;
  visible?: boolean | "legendonly";
  mode?: string;
  fill?: string;
  hoverinfo?: string;
  x?: unknown;
  y?: unknown;
};
type Value = number | string;

const MAX_TRACES = 8;

const list = (v: unknown): Value[] =>
  Array.isArray(v)
    ? v.filter((d): d is Value => typeof d === "string" || (typeof d === "number" && isFinite(d)))
    : [];
/** Plotly's text can hold tags such as <br> and <sub>. */
const plainText = (s: string) => s.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "");
const say = (v: Value) => (typeof v === "number" ? formatSig(v, 3) : plainText(v));
const title = (axis: Partial<Layout["xaxis"]> | undefined) => {
  const t = axis?.title as { text?: string } | string | undefined;
  return plainText((typeof t === "string" ? t : t?.text) ?? "");
};

/** One line or set of points: `null` when there is nothing in it a sentence could say. */
function describeTrace(trace: Trace, index: number): string | null {
  const name = trace.name ? plainText(trace.name) : `Series ${index + 1}`;
  if (!Array.isArray(trace.x) || !Array.isArray(trace.y)) return null;
  // Pairs, so that a gap in one list never shifts the other.
  const points = trace.x
    .map((x, i) => [x as unknown, (trace.y as unknown[])[i]] as const)
    .filter((p): p is readonly [Value, Value] => p.every((v) => list([v]).length === 1));
  const [first, last] = [points[0], points.at(-1)];
  if (!first || !last) return null;
  if (points.length === 1) return `${name}: one point, at ${say(first[0])}, ${say(first[1])}.`;

  if (trace.type === "bar" && points.length <= 12)
    return `${name}, bars: ${points.map(([x, y]) => `${say(x)}, ${say(y)}`).join("; ")}.`;

  const numeric = points.filter((p): p is readonly [Value, number] => typeof p[1] === "number");
  if (numeric.length === 0) return `${name}: ${points.length} points.`;
  const low = numeric.reduce((a, b) => (b[1] < a[1] ? b : a));
  const high = numeric.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (low[1] === high[1] || onlyRounding(low[1], high[1]))
    return `${name}: level at ${say(low[1])}, from ${say(first[0])} to ${say(last[0])}.`;
  const range = `lowest ${say(low[1])} at ${say(low[0])}, highest ${say(high[1])} at ${say(high[0])}`;
  if (trace.mode && !trace.mode.includes("lines"))
    return `${name}: ${points.length} points, ${range}.`;
  return (
    `${name}: starts at ${say(first[1])}, ends at ${say(last[1])}` +
    (points.length > 2 ? `; ${range}.` : ".")
  );
}

/** Whether the spread is so small beside the values that it is the rounding of the arithmetic. */
export const onlyRounding = (low: number, high: number) =>
  high > low && high - low <= 1e-9 * Math.max(Math.abs(low), Math.abs(high));

export function describeChart(data: Data[], layout: Partial<Layout>): string {
  const axes = [
    title(layout.xaxis) && `Across: ${title(layout.xaxis)}.`,
    title(layout.yaxis) && `Up: ${title(layout.yaxis)}.`,
  ].filter(Boolean);
  const said = (data as Trace[])
    .filter((t) => t.visible !== false && t.visible !== "legendonly" && t.hoverinfo !== "skip")
    .map(describeTrace)
    .filter((s): s is string => s !== null);
  const more = said.length - MAX_TRACES;
  return [...axes, ...said.slice(0, MAX_TRACES), ...(more > 0 ? [`And ${more} more.`] : [])].join(
    " ",
  );
}
