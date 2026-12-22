"use client";

import { type RefObject, useEffect, useState } from "react";

import { type Playhead as Head, usePlayhead } from "./playback";

/** Where the picture's moment sits on a chart: x in the chart's units, and y for a path. */
export type Follow = (head: Head) => { x: number; y?: number } | null;

/** The parts of Plotly's figure this reads: where its axes put a value, in pixels. */
interface PlotlyAxis {
  _offset: number;
  _length: number;
  l2p: (v: number) => number;
  d2l: (v: number) => number;
}
type PlotlyElement = HTMLDivElement & {
  _fullLayout?: { xaxis?: PlotlyAxis; yaxis?: PlotlyAxis; _size?: { t: number; h: number } };
  on?: (event: string, cb: () => void) => void;
  removeListener?: (event: string, cb: () => void) => void;
};

/**
 * Ties a chart to the picture above it. Against time, a line marks the moment on screen and what
 * has not happened yet is faded; on a path, a dot marks the body. Only a cover over the drawn
 * chart: the curve itself is complete, so hovering and zooming work on all of it.
 */
export function Playhead({
  chart,
  follow,
  drawn,
}: {
  chart: RefObject<HTMLDivElement | null>;
  follow: Follow;
  /** Changes each time the chart has been drawn, so the marks move with new axes. */
  drawn: number;
}) {
  const head = usePlayhead();
  const [, redraw] = useState(0);
  useEffect(() => {
    const el = chart.current as PlotlyElement | null;
    if (!drawn || !el?.on) return;
    const again = () => redraw((n) => n + 1);
    el.on("plotly_afterplot", again);
    return () => el.removeListener?.("plotly_afterplot", again);
  }, [chart, drawn]);

  const layout = (chart.current as PlotlyElement | null)?._fullLayout;
  const at = head && follow(head);
  const [xa, ya] = [layout?.xaxis, layout?.yaxis];
  if (!drawn || !head || !at || !xa || !ya) return null;
  const px = xa.l2p(xa.d2l(at.x));
  if (!Number.isFinite(px)) return null;
  const x = Math.min(Math.max(px, 0), xa._length);
  if (at.y !== undefined) {
    const py = ya.l2p(ya.d2l(at.y));
    if (px < 0 || px > xa._length || !(py >= 0 && py <= ya._length)) return null;
    return (
      <span
        className="playhead-dot"
        aria-hidden="true"
        style={{ left: xa._offset + px, top: ya._offset + py }}
      />
    );
  }
  if (head.ended) return null;
  return (
    <span
      className="playhead"
      aria-hidden="true"
      style={{
        left: xa._offset + x,
        // The whole plotting area, so stacked graphs that share a time axis move together.
        top: layout?._size?.t ?? ya._offset,
        width: xa._length - x,
        height: layout?._size?.h ?? ya._length,
      }}
    />
  );
}
