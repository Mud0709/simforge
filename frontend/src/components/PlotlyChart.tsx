"use client";

import type { Config, Data, Layout } from "plotly.js";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { onThemeChange } from "@/lib/theme";
import { describeChart, onlyRounding } from "@/lib/charts/describe";
import { INK } from "@/lib/charts/ink";
import { type Line, SLIDE_MS, slideFrame, slidesOf } from "@/lib/charts/slide";
import { useAnswerPoints } from "./AnswerPoints";
import { drawIn } from "@/lib/motion/drawIn";
import { type Follow, Playhead } from "./Playhead";
import { useOfferGraph, usePrinted } from "./ReportGraphs";

interface Props {
  data: Data[];
  layout: Partial<Layout>;
  title: string;
  /** Container height in px (default 380, from CSS). */
  height?: number;
  /** Marks the moment the page's animation shows on this chart. */
  follow?: Follow;
  /**
   * Lines slide to their place instead of jumping there. Named lines start where this says; the
   * others start where the last run drew them. Leave it out for a graph that should not move.
   */
  slide?: Record<string, Line>;
}

/** A camera; the ring round its lens runs the other way, which leaves it open. */
const SAVE_ICON = {
  width: 24,
  height: 24,
  path: "M3 7h4l2-3h6l2 3h4v13H3z M12 9a4 4 0 1 0 0 8a4 4 0 1 0 0-8z",
};

/** Draws each graph again for paper and saves it. Kept apart from `CONFIG`; see there. */
const paperCopy = new WeakMap<HTMLElement, () => unknown>();

/**
 * One object for every graph and every draw: Plotly builds a graph from nothing when its settings
 * differ from last time, and a function made anew counts as different. During a slide that is every
 * frame, which froze pages with a big grid of graphs.
 */
const CONFIG: Partial<Config> = {
  responsive: true,
  displaylogo: false,
  // Fewer stops for the Tab key: selecting does nothing here, and Share uploads to Plotly's site.
  modeBarButtonsToRemove: ["select2d", "lasso2d", "sendChartToCloud", "toImage"],
  modeBarButtonsToAdd: [
    {
      name: "save",
      title: "Download plot as a PNG",
      icon: SAVE_ICON,
      click: (el) => void paperCopy.get(el)?.(),
    },
  ],
};
const PRINTED: Partial<Config> = { ...CONFIG, staticPlot: true };

/** The light theme's colours, for a saved picture: it ends up on white paper. */
const PAPER = { fg: "#1a1d24", grid: "#e3e6ec", surface: "#ffffff", paper: "#ffffff" };

type PlotlyModule = typeof import("plotly.js-cartesian-dist-min");

/** Shares one import between every chart on a page. (Vitest's module mock also needs this:
 *  several imports of a mocked module started at the same moment can get the real one.) */
function once(load: () => Promise<PlotlyModule>): () => Promise<PlotlyModule> {
  let loading: Promise<PlotlyModule> | null = null;
  return () =>
    (loading ??= load().catch((err: unknown) => {
      loading = null; // let a later chart try again
      throw err;
    }));
}

// Plotly's flat charts are a third of the size of all of Plotly, which every page used to wait for.
// Only the WebGL points of a large dataset and a scatter matrix need the whole library. The small one
// draws a type that it lacks as an empty graph, without an error.
const NOT_FLAT = new Set<string | undefined>(["scattergl", "splom"]);
const flat = once(() => import("plotly.js-cartesian-dist-min"));
const whole = once(() => import("plotly.js-dist-min"));
const loadPlotly = (data: Data[]) => (data.some((t) => NOT_FLAT.has(t.type)) ? whole : flat)();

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

/**
 * The y range for lines that are level apart from rounding: 5% either side of their value. Left to
 * itself the axis would zoom in until the last digits of 300 K looked like a jumpy temperature.
 * `on` is the axis they are drawn against, on a graph that has several.
 */
export function levelRange(
  data: Data[],
  axis: Partial<Layout["yaxis"]> = {},
  on = "y",
): [number, number] | null {
  if (axis.range || axis.type || axis.rangemode) return null;
  let [low, high] = [Infinity, -Infinity];
  for (const t of data as { type?: string; y?: unknown; yaxis?: string; error_y?: unknown }[]) {
    if ((t.yaxis ?? "y") !== on) continue;
    if ((t.type && t.type !== "scatter") || t.error_y || !Array.isArray(t.y)) return null;
    for (const v of t.y)
      if (typeof v === "number" && Number.isFinite(v))
        [low, high] = [Math.min(low, v), Math.max(high, v)];
  }
  if (!onlyRounding(low, high)) return null;
  const size = Math.max(Math.abs(low), Math.abs(high));
  const middle = (low + high) / 2;
  return [middle - 0.05 * size, middle + 0.05 * size];
}

/** The layout's extra y axes (`yaxis2` and on), each level where `levelRange` says so. */
function levelAxes(data: Data[], layout: Partial<Layout>): Partial<Layout> {
  const axes = Object.entries(layout).filter(([key]) => /^yaxis\d+$/.test(key));
  return Object.fromEntries(
    axes.map(([key, axis]) => {
      const own = axis as Partial<Layout["yaxis"]>;
      return [key, { ...own, ...fixed(levelRange(data, own, key.replace("axis", ""))) }];
    }),
  );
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
 * Lines thick enough to follow across the page: one that asks for no width, or for the usual 2,
 * is drawn at 3, and a thinner one in proportion. The edges of a shaded band stay as they are.
 */
export function boldLines(data: Data[]): Data[] {
  return data.map((trace) => {
    const t = trace as { mode?: string; fill?: string; line?: { width?: number } };
    if (!t.mode?.includes("lines")) return trace;
    const width = t.line?.width ?? (t.fill && t.fill !== "none" ? 0 : 2);
    if (width === 0 || width > 2.5) return trace;
    return { ...trace, line: { ...t.line, width: width * 1.5 } } as Data;
  });
}

/** An axis name broken at its spaces into as few lines of `room` characters as fit, evenly. */
export function wrapName(name: string, room: number): string {
  const fill = (width: number) =>
    name.split(" ").reduce<string[]>((lines, word) => {
      const line = lines.at(-1);
      return line !== undefined && line.length + 1 + word.length <= width
        ? [...lines.slice(0, -1), `${line} ${word}`]
        : [...lines, word];
    }, []);
  let lines = fill(room);
  for (let width = room - 1; width > 0; width--) {
    const narrower = fill(width);
    if (narrower.length > lines.length) break;
    lines = narrower;
  }
  return lines.join("<br>");
}

/** Axis names too long for the graph as drawn, wrapped: what to hand to Plotly's `relayout`. */
function longNames(el: HTMLElement, layout: Partial<Layout>): Record<string, string> {
  const drawn = (el as { _fullLayout?: Record<string, { _length?: number } | undefined> })
    ._fullLayout;
  const axes = Object.entries(layout).filter(([key]) => /^[xy]axis\d*$/.test(key));
  const stacked = axes.filter(([key]) => key.startsWith("y")).length > 2;
  const wrapped: Record<string, string> = {};
  for (const [key, axis] of axes) {
    const name = (axis as Partial<Layout["yaxis"]>).title?.text;
    const length = drawn?.[key]?._length;
    const text = el.querySelector<SVGTextElement>(`.${key.replace("axis", "")}title`);
    if (!name || name.includes("<br>") || !length || !text?.getComputedTextLength) continue;
    // A name is centred on its axis and may run a little past both ends, unless axes are stacked.
    const room = length + (key.startsWith("x") ? 20 : stacked ? -12 : 50);
    const long = text.getComputedTextLength();
    if (long > room)
      wrapped[`${key}.title.text`] = wrapName(name, Math.floor((name.length * room) / long));
  }
  return wrapped;
}

/** Plotly's own drawing does not know CSS variables, so letters get the theme's colours here. */
function inkLabels(layout: Partial<Layout>, fg: string, surface: string): Partial<Layout> {
  if (!layout.annotations) return layout;
  const swap = (c: unknown) => (c === INK ? fg : c === "var(--surface)" ? surface : c);
  return {
    ...layout,
    annotations: layout.annotations.map((a) => ({
      ...a,
      ...(a.arrowcolor && { arrowcolor: swap(a.arrowcolor) as string }),
      ...(a.bgcolor && { bgcolor: swap(a.bgcolor) as string }),
      ...(a.font?.color && { font: { ...a.font, color: swap(a.font.color) as string } }),
    })),
  };
}

/** An axis held at one range while the lines on it slide. */
const fixed = (range: unknown) =>
  Array.isArray(range) ? { range: [...range], autorange: false as const } : {};

/**
 * Thin wrapper around Plotly. Plotly touches `window`, so it is imported lazily on the
 * client inside an effect; `Plotly.react` diffs against the previous figure for cheap updates.
 */
export function PlotlyChart({ data: own, layout: ownLayout, title, height, follow, slide }: Props) {
  useOfferGraph(title, own, ownLayout);
  const printed = usePrinted();
  const { data, layout } = useAnswerPoints(title, own, ownLayout);
  const ref = useRef<HTMLDivElement>(null);
  // "load": the chart library could not be fetched; "draw": it loaded but rejected the figure.
  const [failed, setFailed] = useState<"load" | "draw" | null>(null);
  const [drawn, setDrawn] = useState(0);
  const inWords = useMemo(() => describeChart(own, ownLayout), [own, ownLayout]);
  const wordsId = useId();
  const hidden = useMemo(() => hiddenOnLogAxes(own, ownLayout), [own, ownLayout]);

  // The colours are read when the chart is drawn, so a theme change draws it again.
  const [theme, setTheme] = useState(0);
  useEffect(() => onThemeChange(() => setTheme((n) => n + 1)), []);

  // One slide per figure: a redraw part-way (a letter arriving, a new theme) carries on from there.
  const motion = useRef<{ own: Data[]; before: Data[] | null; began: number } | null>(null);
  const [replays, setReplays] = useState(0);
  const drawnBy = useRef<PlotlyModule["default"] | null>(null);
  const shown = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    const el = ref.current;
    loadPlotly(data).then(
      async ({ default: Plotly }) => {
        if (cancelled || !el) return;
        // A graph that grows past the limit changes library, and the new one starts afresh.
        if (drawnBy.current !== Plotly) drawnBy.current?.purge(el);
        drawnBy.current = Plotly;
        // From the graph itself: a report is on white paper whatever the theme.
        const styles = getComputedStyle(el);
        const fg = styles.getPropertyValue("--fg").trim() || "#1a1d24";
        const grid = styles.getPropertyValue("--grid").trim() || "#e3e6ec";
        const surface = styles.getPropertyValue("--surface").trim() || "#ffffff";
        const level = levelRange(own, ownLayout.yaxis);
        const figure = (
          traces: Data[],
          axes: Record<string, unknown>,
          { fg, grid, surface, paper }: typeof PAPER,
        ): { data: Data[]; layout: Partial<Layout> } => ({
          data: inkTraces(boldLines(traces), fg),
          layout: {
            margin: { l: 64, r: 16, t: 28, b: 44 },
            paper_bgcolor: paper,
            plot_bgcolor: paper,
            font: {
              family: getComputedStyle(el).fontFamily || "sans-serif",
              color: fg,
              size: 14,
            },
            // Above the plot, where it cannot meet the axis title however short the chart is.
            legend: { orientation: "h", y: 1.01, yanchor: "bottom", x: 0 },
            modebar: { bgcolor: "transparent" },
            // Every axis, also the extra ones of stacked graphs and scatter matrices.
            template: {
              layout: {
                xaxis: { gridcolor: grid, zerolinecolor: grid, automargin: true },
                // Room for the axis name beside long numbers such as 0.00015.
                yaxis: { gridcolor: grid, zerolinecolor: grid, automargin: true },
              },
            },
            ...inkLabels(layout, fg, surface),
            ...levelAxes(own, layout),
            xaxis: { gridcolor: grid, zerolinecolor: grid, ...layout.xaxis, ...fixed(axes.x) },
            yaxis: {
              gridcolor: grid,
              zerolinecolor: grid,
              ...layout.yaxis,
              ...fixed(axes.y ?? level),
            },
          },
        });
        paperCopy.set(el, () =>
          Plotly.downloadImage(
            figure(data, {}, PAPER) as unknown as HTMLElement,
            {
              format: "png",
              width: el.offsetWidth,
              height: el.offsetHeight,
              scale: 3, // sharp enough for a report
              filename: title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, ""),
            } as Parameters<typeof Plotly.downloadImage>[1],
          ),
        );
        const config = printed ? PRINTED : CONFIG;
        const draw = (traces: Data[], axes: Record<string, unknown> = {}) => {
          const drawn = figure(traces, axes, { fg, grid, surface, paper: "transparent" });
          return Plotly.react(el, drawn.data, drawn.layout, config);
        };
        try {
          await draw(data);
          if (!shown.current && !printed) drawIn(el);
          shown.current = true;
          const still = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
          if (slide && !still) {
            if (motion.current?.own !== own)
              motion.current = {
                own,
                before: motion.current?.own ?? null,
                began: performance.now(),
              };
            const { before, began } = motion.current;
            const slides = slidesOf(data, slide, before);
            // The axes stay where the finished graph has them, so only the lines move.
            const full = (el as { _fullLayout?: Record<string, { range?: unknown }> })._fullLayout;
            const axes = { x: full?.xaxis?.range, y: full?.yaxis?.range };
            const step = () => {
              if (cancelled) return;
              const p = (performance.now() - began) / SLIDE_MS;
              void draw(slideFrame(data, slides, p), p < 1 ? axes : {});
              if (p < 1) frame = requestAnimationFrame(step);
            };
            if (slides.size > 0 && performance.now() - began < SLIDE_MS) step();
          }
          const wrapped = longNames(el, layout);
          if (!cancelled && Object.keys(wrapped).length > 0) await Plotly.relayout(el, wrapped);
          // Read out, the drawing is a string of loose axis numbers: the words below stand for it.
          el.querySelectorAll(".main-svg").forEach((s) => s.setAttribute("aria-hidden", "true"));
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
      cancelAnimationFrame(frame);
    };
    // `own` changes with `data`; `slide` only matters at the moment a figure arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, layout, theme, replays]);

  useEffect(() => {
    const el = ref.current;
    return () => {
      if (el) drawnBy.current?.purge(el); // nothing to clean up if nothing was drawn
      drawnBy.current = null;
    };
  }, []);

  return (
    <>
      <div className="chart-box">
        <div
          ref={ref}
          className="chart"
          // Not an "img": the toolbar inside it has buttons.
          role="figure"
          aria-label={title}
          aria-describedby={wordsId}
          style={height ? { height } : undefined}
        />
        {follow && <Playhead chart={ref} follow={follow} drawn={drawn} />}
      </div>
      <p className="sr-only" id={wordsId}>
        {inWords}
      </p>
      {slide && Object.keys(slide).length > 0 && (
        <button
          type="button"
          className="link chart-replay"
          onClick={() => {
            motion.current = null;
            setReplays((n) => n + 1);
          }}
        >
          Show the shift again
        </button>
      )}
      {slide && (
        <p className="note slide-note">
          When a line moves here, only its old and new places are worked out, not the ones between.
        </p>
      )}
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
