"use client";

import type { Data, Layout } from "plotly.js";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";

/** A graph as its page asked for it, so a report can draw it again. */
export interface Drawn {
  title: string;
  data: Data[];
  layout: Partial<Layout>;
}

const OnScreen = createContext<RefObject<Set<Drawn>> | null>(null);
export const Printed = createContext(false);

/** True inside a report: a graph there is still, plain and drawn for white paper. */
export const usePrinted = () => useContext(Printed);

/** Lets the report of a page find the graph that is open on it. */
export function ReportGraphs({ children }: { children: ReactNode }) {
  const drawn = useRef(new Set<Drawn>());
  return <OnScreen.Provider value={drawn}>{children}</OnScreen.Provider>;
}

/** Called by every graph while it is on the page. */
export function useOfferGraph(title: string, data: Data[], layout: Partial<Layout>) {
  const drawn = useContext(OnScreen);
  const printed = usePrinted();
  useEffect(() => {
    const set = drawn?.current;
    if (!set || printed) return;
    const graph = { title, data, layout };
    set.add(graph);
    return () => void set.delete(graph);
  }, [drawn, printed, title, data, layout]);
}

/** The graphs open on the page now. */
export function useOpenGraphs(): () => Drawn[] {
  const drawn = useContext(OnScreen);
  return () => [...(drawn?.current ?? [])];
}
