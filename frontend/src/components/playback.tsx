"use client";

import type { PageSpeed } from "@/lib/animation/timeline";
import { keep, keptSpeed } from "@/lib/runs/keptRun";
import { CancelRun } from "./CancelRun";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

/** Where the animation is: the model time shown, and whether it has reached the end. */
export interface Playhead {
  index: number;
  tau: number;
  ended: boolean;
}

/**
 * The animation's position, shared between the scene that owns the clock and the graphs that
 * follow it. A small store rather than React state in the workspace, so a frame re-renders only
 * what shows the playhead and never the whole page.
 */
export interface PlaybackStore {
  get: () => Playhead | null;
  set: (p: Playhead | null) => void;
  subscribe: (cb: () => void) => () => void;
}

export function createPlaybackStore(): PlaybackStore {
  let current: Playhead | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (p) => {
      current = p;
      listeners.forEach((l) => l());
    },
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}

/** The speed the page plays at, kept from one run's player to the next, and through a reload. */
function createSpeedStore() {
  let speed: PageSpeed | null = null;
  return {
    get: () => (speed ??= keptSpeed()),
    set: (next: PageSpeed) => {
      speed = next;
      keep({ speed });
    },
  };
}

/** How many run bars are on the page, so the workspace knows when the picture brought none. */
function createBarCount() {
  let bars = 0;
  const listeners = new Set<() => void>();
  const change = (by: number) => {
    bars += by;
    listeners.forEach((l) => l());
  };
  return {
    any: () => bars > 0,
    add: () => {
      change(1);
      return () => change(-1);
    },
    subscribe: (cb: () => void) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
  };
}

interface LabContext {
  playback: PlaybackStore;
  bars: ReturnType<typeof createBarCount>;
  speed: ReturnType<typeof createSpeedStore>;
  /** The page's run button, placed at the start of the bar under the picture. */
  runButton: ReactNode;
}

const Context = createContext<LabContext | null>(null);

export function LabProvider({
  runButton,
  children,
}: {
  runButton: ReactNode;
  children: ReactNode;
}) {
  const [playback] = useState(createPlaybackStore);
  const [bars] = useState(createBarCount);
  const [speed] = useState(createSpeedStore);
  return (
    <Context.Provider value={{ playback, bars, speed, runButton }}>{children}</Context.Provider>
  );
}

/** The workspace around this component, or null when it is used on its own. */
export const useLab = () => useContext(Context);

const nothing = () => () => {};
const none = () => null;

/** The playhead now, or null when nothing on this page plays. */
export function usePlayhead(): Playhead | null {
  const lab = useLab();
  return useSyncExternalStore(lab?.playback.subscribe ?? nothing, lab?.playback.get ?? none, none);
}

const Bar = ({ lab, children }: { lab: LabContext | null; children?: ReactNode }) => (
  <div className="run-bar">
    {lab?.runButton}
    {lab && <CancelRun />}
    {children}
  </div>
);

/** The bar under the picture: the run button first, then any playback controls. */
export function RunBar({ children }: { children?: ReactNode }) {
  const lab = useLab();
  const add = lab?.bars.add;
  useLayoutEffect(() => add?.(), [add]);
  if (!lab && !children) return null;
  return <Bar lab={lab}>{children}</Bar>;
}

/**
 * The run button for a picture that draws a still, and so has no player to carry it: without this
 * the page could not be run again. Shows nothing while the picture has a bar of its own.
 */
export function RunBarIfMissing() {
  const lab = useLab();
  const bars = lab?.bars;
  const [missing, setMissing] = useState(false);
  // Asked only after the picture is in the page: a first guess of "none" would show two for a moment.
  useLayoutEffect(() => {
    if (!bars) return;
    const check = () => setMissing(!bars.any());
    check();
    return bars.subscribe(check);
  }, [bars]);
  return missing ? <Bar lab={lab} /> : null;
}
