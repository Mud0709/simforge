/**
 * Curves that slide: a line starts where it was and moves to where this run puts it. Only the two
 * ends are results; the frames between are straight blends that show which line moved and which way.
 */
import type { Data } from "plotly.js";

/** Where a named line starts. */
export interface Line {
  x: readonly number[];
  y: readonly number[];
}

export const SLIDE_MS = 1100;

const numbers = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((n) => typeof n === "number" && Number.isFinite(n));

const named = (t: Data) => t as { name?: string; mode?: string; x?: unknown; y?: unknown };

/**
 * The lines of `data` that have somewhere to slide from: the start the page gives, or else the line
 * of the same name in the graph drawn before. A line with a different number of points, or one that
 * is already in place, does not slide.
 */
export function slidesOf(
  data: Data[],
  from: Record<string, Line>,
  before: Data[] | null,
): Map<number, Line> {
  const out = new Map<number, Line>();
  data.forEach((trace, i) => {
    const { name, mode, x, y } = named(trace);
    if (!name || !mode?.includes("lines") || !numbers(x) || !numbers(y)) return;
    const old = from[name] ?? before?.map(named).find((t) => t.name === name);
    if (!old || !numbers(old.x) || !numbers(old.y)) return;
    if (old.x.length !== x.length || old.y.length !== y.length) return;
    const [ox, oy] = [old.x, old.y];
    if (x.every((v, k) => v === ox[k]) && y.every((v, k) => v === oy[k])) return;
    out.set(i, { x: ox, y: oy });
  });
  return out;
}

/** Quick to start and gentle to land. */
const ease = (p: number) => 1 - (1 - p) ** 3;

/** The graph a share `p` (0 to 1) of the way through the slide. */
export function slideFrame(data: Data[], slides: Map<number, Line>, p: number): Data[] {
  if (p >= 1) return data;
  const e = ease(Math.max(0, p));
  const blend = (a: readonly number[], b: readonly number[]) =>
    b.map((v, k) => a[k]! + e * (v - a[k]!));
  return data.map((trace, i) => {
    const old = slides.get(i);
    if (!old) return trace;
    const { x, y } = trace as { x: number[]; y: number[] };
    return { ...trace, x: blend(old.x, x), y: blend(old.y, y) } as Data;
  });
}
