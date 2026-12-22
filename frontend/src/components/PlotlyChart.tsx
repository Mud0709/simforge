"use client";

import type { Config, Data, Layout } from "plotly.js";
import { useEffect, useMemo, useRef, useState } from "react";

import { INK } from "@/lib/charts/ink";
import { type Follow, Playhead } from "./Playhead";

interface Props {
  data: Data[];
  layout: Partial<Layout>;
  title: string;
  /** Container height in px (default 380, from CSS). */
  height?: number;
  /** Marks the moment the page's animation shows on this chart. */
  follow?: Follow;
}

const CONFIG: Partial<Config> = { responsive: true, displaylogo: false };

// Every chart on a page shares one import of Plotly. (Vitest's module mock also needs this:
// several imports of a mocked module started at the same moment can get the real one.)
let plotly: Promise<typeof import("plotly.js-dist-min")> | null = null;
function loadPlotly() {
  plotly ??= import("plotly.js-dist-min").catch((err: unknown) => {
    plotly = null; // let a later chart try again
    throw err;
  });
  return plotly;
}

/**
 * Values a log axis cannot show (zero or negative), counted over every trace's plain-array x
 * and y on the main axes (typed arrays and second axes are not used by any chart yet).
 */
export function hiddenOnLogAxes(data: Data[], layout: Partial<Layout>): number {
  const count = (values: unknown) =>
    Array.isArray(values) ? values.filter((v) => typeof v === "number" && v <= 0).length : 0;
  let hidden = 0;
  for (const trace of data as { x?: unknown; y?: unknown }[]) {
    if (layout.xaxis?.type === "log") hidden += count(trace.x);
    if (layout.yaxis?.type === "log") hidden += count(trace.y);
  }
  return hidden;
}

/** Traces with INK replaced by the theme's own colour, in lines, markers and error bars. */
export function inkTraces(data: Data[], colour: string): Data[] {
  return data.map((trace) => {
    const out = { ...trace } as Record<string, unknown>;
    for (const key of ["line", "marker", "error_x", "error_y"]) {
      const part = out[key] as { color?: unknown } | undefined;
      if (part?.color === INK) out[key] = { ...part, color: colour };
    }
    return out as Data;
  });
}

/**
 * Thin wrapper around Plotly. Plotly touches `window`, so it is imported lazily on the
 * client inside an effect; `Plotly.react` diffs against the previous figure for cheap updates.
 */
export function PlotlyChart({ data, layout, title, height, follow }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // "load": the chart library could not be fetched; "draw": it loaded but rejected the figure.
  const [failed, setFailed] = useState<"load" | "draw" | null>(null);
  const [drawn, setDrawn] = useState(0);
  const hidden = useMemo(() => hiddenOnLogAxes(data, layout), [data, layout]);

  // The colours are read when the chart is drawn, so a theme change draws it again.
  const [theme, setTheme] = useState(0);
  useEffect(() => {
    const dark = window.matchMedia?.("(prefers-color-scheme: dark)");
    const redraw = () => setTheme((n) => n + 1);
    dark?.addEventListener("change", redraw);
    return () => dark?.removeEventListener("change", redraw);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const el = ref.current;
    loadPlotly().then(
      async ({ default: Plotly }) => {
        if (cancelled || !el) return;
        const styles = getComputedStyle(document.documentElement);
        const fg = styles.getPropertyValue("--fg").trim() || "#1a1d24";
        const grid = styles.getPropertyValue("--grid").trim() || "#e3e6ec";
        try {
          await Plotly.react(
            el,
            inkTraces(data, fg),
            {
              margin: { l: 64, r: 16, t: 28, b: 44 },
              paper_bgcolor: "transparent",
              plot_bgcolor: "transparent",
              font: { family: "inherit", color: fg, size: 12 },
              // Above the plot, where it cannot meet the axis title however short the chart is.
              legend: { orientation: "h", y: 1.01, yanchor: "bottom", x: 0 },
              modebar: { bgcolor: "transparent" },
              ...layout,
              xaxis: { gridcolor: grid, zerolinecolor: grid, ...layout.xaxis },
              yaxis: { gridcolor: grid, zerolinecolor: grid, ...layout.yaxis },
            },
            CONFIG,
          );
          if (!cancelled) {
            setFailed(null);
            setDrawn((n) => n + 1);
          }
        } catch {
          // Plotly loaded but could not draw this figure: a fault in the page, not the network.
          if (!cancelled) setFailed("draw");
        }
      },
      () => {
        // The chart library could not be fetched (offline, or a new deployment): say so
        // instead of leaving an empty box.
        if (!cancelled) setFailed("load");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [data, layout, theme]);

  useEffect(() => {
    const el = ref.current;
    return () => {
      if (el)
        loadPlotly()
          .then(({ default: Plotly }) => Plotly.purge(el))
          .catch(() => {}); // nothing was drawn, so nothing to clean up
    };
  }, []);

  return (
    <>
      <div className="chart-box">
        <div
          ref={ref}
          className="chart"
          role="img"
          aria-label={title}
          style={height ? { height } : undefined}
        />
        {follow && <Playhead chart={ref} follow={follow} drawn={drawn} />}
      </div>
      {hidden > 0 && (
        <p className="note" data-testid="log-hidden">
          {hidden === 1 ? "1 value" : `${hidden} values`} of 0 or below cannot be drawn on this
          chart&apos;s log scale and {hidden === 1 ? "is" : "are"} left out.
        </p>
      )}
      {failed === "load" && (
        <p className="api-error" role="alert">
          The chart “{title}” could not be loaded. Check the connection and reload the page.
        </p>
      )}
      {failed === "draw" && (
        <p className="api-error" role="alert">
          The chart “{title}” could not be drawn. The numbers on this page are unaffected; please
          report this chart.
        </p>
      )}
    </>
  );
}
