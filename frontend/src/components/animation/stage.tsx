/** Shared parts of the moving pictures: colours, a metre ruler, arrows. */
import type { ReactNode } from "react";

/** One colour per body, the same in every picture and on its graphs. */
export const BODY_COLOURS = [
  "#e4570f",
  "#2563eb",
  "#17803d",
  "#9333ea",
  "#db2777",
  "#0891b2",
  "#b7791f",
  "#4b5563",
];

/** Colours that follow the page's light or dark theme. */
export const INK = "var(--fg)";
export const SOFT = "var(--muted)";

/** The nearest 1, 2 or 5 times a power of ten to span / n: a round spacing for about n marks. */
export function niceStep(span: number, n: number): number {
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return Number(((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p).toPrecision(9));
}

/** A number as short as it can be, to four figures. */
export const plain = (v: number) =>
  Math.abs(v) >= 1e6 || (v !== 0 && Math.abs(v) < 1e-3)
    ? v.toExponential(1).replace("-", "−")
    : String(Number(v.toPrecision(4))).replace("-", "−");

/** Hundredths of a pixel: enough for drawing, and the same text on the server and in a browser. */
export const px = (v: number) => Math.round(v * 100) / 100;

/** Marks every round distance along the ground, with its number in metres. */
export function Ruler({
  toX,
  width,
  y,
  fill = SOFT,
  count = 8,
}: {
  toX: (x: number) => number;
  width: number;
  y: number;
  fill?: string;
  count?: number;
}) {
  const scale = toX(1) - toX(0);
  const [lo, hi] = [-toX(0) / scale, (width - toX(0)) / scale];
  const step = niceStep(hi - lo, count);
  const marks: ReactNode[] = [];
  for (let k = Math.ceil(lo / step); k * step <= hi && marks.length < 40; k++) {
    const m = k * step;
    const x = px(toX(m));
    if (x < 14 || x > width - 14) continue;
    marks.push(
      <g key={k}>
        <path d={`M${x} ${y}v7`} stroke={fill} strokeWidth={1.5} />
        <text x={x} y={y + 21} textAnchor="middle" fontSize={12} fill={fill}>
          {m === 0 ? "0 m" : plain(m)}
        </text>
      </g>,
    );
  }
  return <g aria-hidden="true">{marks}</g>;
}

/** An arrow from one point to another; nothing when it would be too short to read. */
export function Arrow({
  from: [x, y],
  to: [ex, ey],
  colour,
  width = 3,
}: {
  from: readonly [number, number];
  to: readonly [number, number];
  colour: string;
  width?: number;
}) {
  const length = Math.hypot(ex - x, ey - y);
  if (!(length >= 5)) return null;
  const a = Math.atan2(ey - y, ex - x);
  const h = Math.min(11, length * 0.6);
  const wing = (d: number) => `${px(ex - h * Math.cos(a + d))} ${px(ey - h * Math.sin(a + d))}`;
  return (
    <g>
      <path
        d={`M${px(x)} ${px(y)}L${px(ex - Math.cos(a) * h * 0.7)} ${px(ey - Math.sin(a) * h * 0.7)}`}
        stroke={colour}
        strokeWidth={width}
        strokeLinecap="round"
      />
      <path d={`M${px(ex)} ${px(ey)}L${wing(0.45)}L${wing(-0.45)}Z`} fill={colour} />
    </g>
  );
}
