"use client";

import type { Annotations, Data, Layout } from "plotly.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { ModelResponse } from "@/lib/api/client";
import { INK } from "@/lib/charts/ink";
import { explain } from "@/lib/workspace/explain";
import { type Mark, marksFor } from "@/lib/workspace/points";
import { Maths } from "./Maths";

interface Points {
  model: string;
  answer: string;
  /** The marks each graph on screen is showing. */
  shown: Record<string, readonly Mark[]>;
  show: (graph: string, marks: readonly Mark[]) => void;
}

const Context = createContext<Points | null>(null);
const NO_MARKS: readonly Mark[] = [];
const key = (m: Mark) => `${m.after}.${m.nth}`;

/**
 * Shares the answer of the run on screen with its graphs. A graph marks the points it can, and
 * only those are lettered, so a letter in the sentence always has a letter on a graph.
 */
export function AnswerPoints({
  previous,
  current,
  children,
}: {
  previous: ModelResponse | null;
  /** The run on screen, or null when there is none or it is out of date. */
  current: ModelResponse | null;
  children: ReactNode;
}) {
  const answer = useMemo(() => (current && explain(previous, current)) ?? "", [previous, current]);
  const [shown, setShown] = useState<Record<string, readonly Mark[]>>({});
  const show = useCallback((graph: string, marks: readonly Mark[]) => {
    setShown((was) => {
      const same = (was[graph] ?? NO_MARKS).map(key).join() === marks.map(key).join();
      return same ? was : { ...was, [graph]: marks };
    });
  }, []);
  const model = current?.model.id ?? "";
  const value = useMemo(() => ({ model, answer, shown, show }), [model, answer, shown, show]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** A Lorenz graph already calls two areas A and B, as in Gini = A/(A + B), so its points don't. */
const FIRST_LETTER: Record<string, string> = { "economy.foundations.inequality": "P" };

/** The letter of every mark on screen, in the order the answer mentions them. */
function letters({ shown, model }: Pick<Points, "shown" | "model">): Map<string, string> {
  const first = (FIRST_LETTER[model] ?? "A").charCodeAt(0);
  const all = new Map(Object.values(shown).flatMap((ms) => ms.map((m) => [key(m), m])));
  const inOrder = [...all.values()].sort((a, b) => a.after - b.after || a.nth - b.nth);
  return new Map(inOrder.map((m, i) => [key(m), String.fromCharCode(first + i)]));
}

/** The answer, with a letter after each phrase that is marked on a graph. */
export function MarkedAnswer({ text }: { text: string }) {
  const points = useContext(Context);
  if (!points || points.answer !== text) return <Maths text={text} />;
  const parts: ReactNode[] = [];
  const named = letters(points);
  let from = 0;
  for (const [id, letter] of named) {
    const at = Math.min(Number(id.split(".")[0]), text.length);
    parts.push(
      <Maths key={`before ${id}`} text={text.slice(from, at)} />,
      <span key={id} className="point-letter">
        <span className="sr-only"> (point </span>
        {letter}
        <span className="sr-only">)</span>
      </span>,
    );
    from = at;
  }
  return (
    <>
      {parts}
      <Maths text={text.slice(from)} />
    </>
  );
}

/** What a graph adds for the answer: a dot on each point of a line, and a letter just off it. */
export function useAnswerPoints(
  title: string,
  data: Data[],
  layout: Partial<Layout>,
): { data: Data[]; layout: Partial<Layout> } {
  const points = useContext(Context);
  const { model, answer, show, shown } = points ?? {};
  const marks = useMemo(
    () => (model && answer ? marksFor(model, answer, title, data) : NO_MARKS),
    [model, answer, title, data],
  );
  useEffect(() => {
    show?.(title, marks);
    return () => show?.(title, NO_MARKS);
  }, [show, title, marks]);

  return useMemo(() => {
    if (!shown || marks.length === 0) return { data, layout };
    const named = letters({ shown, model: model ?? "" });
    /** Every number drawn against an axis: how far up a point is decides where its letter goes. */
    const spread = (axis: "x" | "y", yaxis: string) => {
      const all = data.flatMap((t) => {
        const own = t as { x?: unknown; y?: unknown; yaxis?: string };
        const vs = (own.yaxis ?? "y") === yaxis ? own[axis] : [];
        return Array.isArray(vs) ? vs.filter((v): v is number => typeof v === "number") : [];
      });
      const [low, high] = all.reduce(
        ([a, b], v) => [Math.min(a, v), Math.max(b, v)],
        [Infinity, -Infinity],
      );
      return (v: number | string) =>
        typeof v === "number" && high > low ? (v - low) / (high - low) : 0.5;
    };
    const log = (axis: "xaxis" | "yaxis", v: number | string) =>
      layout[axis]?.type === "log" && typeof v === "number" ? Math.log10(v) : v;
    const labels = marks.map((m): Partial<Annotations> => {
      const [across, up] = [spread("x", m.yaxis), spread("y", m.yaxis)];
      const height = up(m.y);
      const near = marks.find(
        (o) =>
          o !== m &&
          o.yaxis === m.yaxis &&
          (o.x === m.x || Math.abs(across(o.x) - across(m.x)) < 0.05) &&
          Math.abs(up(o.y) - height) < 0.35,
      );
      // Two points close together take opposite sides. Otherwise the letter goes above, or below
      // near the top. Near the bottom it goes beside, clear of the axis and the line overhead.
      const beside = height < 0.08 || (near !== undefined && height < 0.15 && up(near.y) > height);
      const below = near ? up(near.y) > height : height > 0.8;
      return {
        x: log("xaxis", m.x),
        y: log("yaxis", m.y),
        yref: m.yaxis as Annotations["yref"],
        text: `<b>${named.get(key(m)) ?? ""}</b>`,
        showarrow: true,
        arrowhead: 0,
        arrowwidth: 1.5,
        arrowcolor: INK,
        standoff: 6,
        ax: m.bar
          ? { left: -30, right: 30, up: 0, down: 0 }[m.bar]
          : beside
            ? near
              ? 30
              : -30
            : 0,
        ay: m.bar ? { left: 0, right: 0, up: -30, down: 30 }[m.bar] : beside ? 0 : below ? 30 : -30,
        font: { size: 14, color: "var(--surface)" },
        bgcolor: INK,
        borderpad: 4,
      };
    });
    // A point the graph draws itself keeps its own colour, so it matches the legend.
    const dotted = marks.filter((m) => !m.bar && !m.drawn);
    const dots = [...new Set(dotted.map((m) => m.yaxis))].map((yaxis) => {
      const own = dotted.filter((m) => m.yaxis === yaxis);
      return {
        x: own.map((m) => m.x),
        y: own.map((m) => m.y),
        yaxis,
        name: "Points in the answer",
        type: "scatter",
        mode: "markers",
        marker: { color: INK, size: 12 },
        hoverinfo: "skip",
        showlegend: false,
        cliponaxis: false,
      } as Data;
    });
    return {
      data: [...data, ...dots],
      layout: { ...layout, annotations: [...(layout.annotations ?? []), ...labels] },
    };
  }, [data, layout, marks, shown, model]);
}
