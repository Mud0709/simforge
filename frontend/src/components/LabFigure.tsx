/**
 * Small line drawings for the menus and the home page, one per topic. Each curve comes from the
 * topic's own formula with settings picked to look clear at this size. They are pictures, not
 * results, so they are hidden from screen readers.
 */
import type { ReactNode } from "react";

export const W = 128;
export const H = 56;

/** A curve through `n` + 1 points, `u` running from 0 to 1 across the drawing. */
export function curve(y: (u: number) => number, from = 4, to = W - 4, n = 48): string {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    return `${i ? "L" : "M"}${(from + (to - from) * u).toFixed(1)} ${y(u).toFixed(1)}`;
  }).join("");
}

export const main = (d: string) => <path className="fig-main" pathLength={1} d={d} />;
export const soft = (d: string) => <path className="fig-soft" d={d} />;
export const dashed = (d: string) => <path className="fig-soft" strokeDasharray="3 4" d={d} />;
export const dot = (x: number, y: number, r = 4) => (
  <circle className="fig-dot" cx={x} cy={y} r={r} />
);
export const axes = soft(`M4 4V52H${W - 4}`);

export const SCATTER = [
  [14, 42], [26, 45], [36, 34], [48, 38], [60, 27], [72, 31], [84, 19], [98, 23], [112, 12],
] as const; // prettier-ignore

/** The least-squares line through the points. */
export function fitted(points: readonly (readonly [number, number])[]) {
  const mean = (k: 0 | 1) => points.reduce((s, p) => s + p[k], 0) / points.length;
  const [mx, my] = [mean(0), mean(1)];
  const slope =
    points.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) /
    points.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  return (x: number) => my + slope * (x - mx);
}
export const line = fitted(SCATTER);

const PRICES = [40, 36, 39, 31, 34, 27, 30, 24] as const;
const HOLD = [44, 40, 43, 35, 38, 30, 33, 26, 29, 22] as const;
const RULE = [44, 42, 43, 39, 37, 33, 30, 22, 20, 11] as const;
export const steps = (v: readonly number[], to: number) =>
  v.map((y, i) => `${i ? "L" : "M"}${(6 + ((to - 6) * i) / (v.length - 1)).toFixed(1)} ${y}`).join(""); // prettier-ignore

const FIGURES: Record<string, ReactNode> = {
  Motion: (
    <>
      {soft(`M4 50H${W - 4}`)}
      {main(curve((u) => 50 - 4 * 40 * u * (1 - u), 10, 112))}
      {dot(112, 50)}
    </>
  ),
  Oscillations: (
    <>
      {dashed(curve((u) => 28 - 23 * Math.exp(-2.4 * u)))}
      {dashed(curve((u) => 28 + 23 * Math.exp(-2.4 * u)))}
      {main(curve((u) => 28 - 23 * Math.exp(-2.4 * u) * Math.cos(9 * Math.PI * u), 4, W - 4, 120))}
    </>
  ),
  "Collisions and gases": (
    <>
      {soft(`M4 50H${W - 4}`)}
      <circle className="fig-main" pathLength={1} cx={34} cy={34} r={15} />
      <circle className="fig-dot" cx={84} cy={41} r={8} />
      {main("M98 41H120M114 36L120 41L114 46")}
    </>
  ),
  Fields: (
    <>
      <ellipse className="fig-main" pathLength={1} cx={56} cy={28} rx={50} ry={23} />
      {/* The star sits at a focus: √(50² − 23²) = 44.4 from the middle. */}
      <circle className="fig-ink" cx={56 + 44.4} cy={28} r={5} />
      {dot(56 + 50 * Math.cos(3.9), 28 + 23 * Math.sin(3.9))}
    </>
  ),
  Macroeconomics: (
    <>
      {axes}
      {main("M20 48L104 8")}
      {soft("M20 8L104 48")}
      {dot(62, 28)}
    </>
  ),
  "New Keynesian model": (
    <>
      {dashed(`M4 44H${W - 4}`)}
      {main(curve((u) => 44 - 36 * (6 * u) * Math.exp(1 - 6 * u)))}
    </>
  ),
  Data: (
    <>
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <rect
            key={`${r}${c}`}
            className={r === 2 && c === 1 ? "fig-gap" : r === 0 ? "fig-ink" : "fig-cell"}
            x={4 + c * 30}
            y={5 + r * 12.5}
            width={25}
            height={8.5}
            rx={1.5}
          />
        )),
      )}
    </>
  ),
  Statistics: (
    <>
      {axes}
      {main(`M10 ${line(10).toFixed(1)}L118 ${line(118).toFixed(1)}`)}
      {SCATTER.map(([x, y]) => (
        <circle key={x} className="fig-ink" cx={x} cy={y} r={2.4} />
      ))}
    </>
  ),
  "Time series": (
    <>
      {/* A random walk's interval widens with the square root of the time ahead. */}
      <path
        className="fig-band"
        d={`${curve((u) => 24 - 19 * Math.sqrt(u), 78, 124)}${curve(
          (u) => 24 + 19 * Math.sqrt(1 - u),
          124,
          78,
        ).replace("M", "L")}Z`}
      />
      {main(steps(PRICES, 78))}
      {dashed("M78 24H124")}
      {dot(78, 24, 3.5)}
    </>
  ),
  Backtesting: (
    <>
      {axes}
      {soft(steps(HOLD, 118))}
      {main(steps(RULE, 118))}
    </>
  ),
};

// The IB menu and the home page's lab cards borrow the topic that says most about the subject.
const SAME_AS: Record<string, string> = {
  Physics: "Fields",
  Economics: "Macroeconomics",
  Quant: "Time series",
  "IB Physics": "Motion",
  "IB Economics": "Macroeconomics",
  "IB Maths: data": "Statistics",
};

/** The drawing for a topic or lab. A topic without one leaves the space empty. */
export function LabFigure({ of }: { of: string }) {
  return (
    <svg className="lab-figure" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {FIGURES[SAME_AS[of] ?? of]}
    </svg>
  );
}
