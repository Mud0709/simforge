/** The drawing area shared by the IB Foundations pictures: it fills the stage at any width. */
import type { ReactNode } from "react";

import { useSize } from "@/lib/workspace/useSize";
import { SceneNote } from "../animation/SceneNote";
import { INK } from "../animation/stage";

/** `label` says what the picture shows; `note` is the text under it, after a line of `live` readings. */
export function Stage({
  label,
  live,
  note,
  id = "scene",
  children,
}: {
  label: string;
  live?: ReactNode;
  note: ReactNode | ((width: number, height: number) => ReactNode);
  /** Another test id, for a drawing that sits among the graphs. */
  id?: string;
  children: (width: number, height: number) => ReactNode;
}) {
  const [ref, { width, height }] = useSize<SVGSVGElement>({ width: 900, height: 340 });
  return (
    <div data-testid={id}>
      <svg
        ref={ref}
        className="stage"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
      >
        <rect width={width} height={height} fill="var(--field)" />
        {children(width, height)}
      </svg>
      <SceneNote live={live} testId={`${id}-caption`}>
        {typeof note === "function" ? note(width, height) : note}
      </SceneNote>
    </div>
  );
}

/** Text on a picture, with an edge in the background colour so lines behind it don't cut it. */
export function Label({
  x,
  y,
  children,
  colour = INK,
  anchor = "middle",
  size = 13,
}: {
  x: number;
  y: number;
  children: ReactNode;
  colour?: string;
  anchor?: "start" | "middle" | "end";
  size?: number;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={size}
      fontWeight={600}
      fill={colour}
      stroke="var(--field)"
      strokeWidth={4}
      paintOrder="stroke"
    >
      {children}
    </text>
  );
}

/** A time grid from 0 to `end` with `n` steps, for motion that has an exact formula. */
export const evenTimes = (end: number, n = 400) =>
  Array.from({ length: n + 1 }, (_, i) => (end * i) / n);
