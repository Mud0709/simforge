"use client";

import { CancelRun } from "./CancelRun";
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";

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

interface LabContext {
  playback: PlaybackStore;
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
  return <Context.Provider value={{ playback, runButton }}>{children}</Context.Provider>;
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

/** The bar under the picture: the run button first, then any playback controls. */
export function RunBar({ children }: { children?: ReactNode }) {
  const lab = useLab();
  if (!lab && !children) return null;
  return (
    <div className="run-bar">
      {lab?.runButton}
      {lab && <CancelRun />}
      {children}
    </div>
  );
}
