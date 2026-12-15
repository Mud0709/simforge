"use client";

import type { Config, Data, Layout } from "plotly.js";
import { useEffect, useMemo, useRef, useState } from "react";

import { resolveTokens } from "@/lib/theme/tokens";

interface Props {
  data: Data[];
  layout: Partial<Layout>;
  title: string;
  /** Container height in px (default 380, from CSS). */
  height?: number;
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

/** "dark" or "light", following prefers-color-scheme, so charts redraw when the scheme changes. */
function useColourScheme(): "dark" | "light" {
  const [scheme, setScheme] = useState<"dark" | "light">("light");
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setScheme(mq.matches ? "dark" : "light");
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return scheme;
}

/**
 * Thin wrapper around Plotly. Plotly touches `window`, so it is imported lazily on the
 * client inside an effect; `Plotly.react` diffs against the previous figure for cheap updates.
 */
export function PlotlyChart({ data, layout, title, height }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // "load": the chart library could not be fetched; "draw": it loaded but rejected the figure.
  const [failed, setFailed] = useState<"load" | "draw" | null>(null);
  const scheme = useColourScheme();
  const hidden = useMemo(() => hiddenOnLogAxes(data, layout), [data, layout]);

  useEffect(() => {
    let cancelled = false;
    const el = ref.current;
    loadPlotly().then(
      async ({ default: Plotly }) => {
        if (cancelled || !el) return;
        try {
          // Colours are design tokens (src/app/tokens.css), resolved at draw time, so the chart
          // follows the page's light or dark scheme.
          await Plotly.react(
            el,
            resolveTokens(data),
            resolveTokens({
              margin: { l: 64, r: 16, t: 16, b: 52 },
              paper_bgcolor: "transparent",
              plot_bgcolor: "transparent",
              font: { family: "inherit", color: "var(--fg)", size: 12 },
              legend: { orientation: "h", y: -0.22 },
              ...layout,
              xaxis: { gridcolor: "var(--grid)", zerolinecolor: "var(--grid)", ...layout.xaxis },
              yaxis: { gridcolor: "var(--grid)", zerolinecolor: "var(--grid)", ...layout.yaxis },
            }),
            CONFIG,
          );
          if (!cancelled) setFailed(null);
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
  }, [data, layout, scheme]);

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
      <div
        ref={ref}
        className="chart"
        role="img"
        aria-label={title}
        style={height ? { height } : undefined}
      />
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
