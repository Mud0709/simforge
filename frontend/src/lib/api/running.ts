import { useSyncExternalStore } from "react";

/**
 * The runs the server is working on for this browser tab. Every page shares it, so one Cancel
 * button works everywhere, and leaving a page stops the run nobody is waiting for any more.
 */
interface Running {
  controller: AbortController;
  /** The page that asked for it. */
  path: string;
  /**
   * What had the keyboard focus, usually the run button. A browser takes the focus away from a
   * button that is switched off during a run, so it is given back afterwards.
   */
  from: Element | null;
  /** The connection dropped, so the run was sent a second time. */
  resent: boolean;
}

let running: readonly Running[] = [];
const listeners = new Set<() => void>();
const change = (next: readonly Running[]) => {
  running = next;
  listeners.forEach((l) => l());
};

/** Note that a run has started; `done` must be called however it ends. */
export function startRun(): { signal: AbortSignal; resent: () => void; done: () => void } {
  const run: Running = {
    controller: new AbortController(),
    path: typeof window === "undefined" ? "" : window.location.pathname,
    from: typeof document === "undefined" ? null : document.activeElement,
    resent: false,
  };
  change([...running, run]);
  return {
    signal: run.controller.signal,
    resent: () => {
      run.resent = true;
      change([...running]);
    },
    done: () => {
      change(running.filter((r) => r !== run));
      setTimeout(() => {
        if (typeof document === "undefined") return; // the page has closed meanwhile
        const lost = document.activeElement === document.body || !document.activeElement;
        if (!lost || !(run.from instanceof HTMLElement)) return;
        // A new picture can bring a new run button with it: the focus goes to that one.
        const back = run.from.isConnected
          ? run.from
          : run.from.matches('button[type="submit"]')
            ? document.querySelector<HTMLElement>('.run-bar button[type="submit"]')
            : null;
        back?.focus({ preventScroll: true });
      }, 50); // once the page has switched the button on again
    },
  };
}

/** Stop every run of this tab. */
export function cancelRuns() {
  running.forEach((r) => r.controller.abort());
}

/** Stop the runs that other pages asked for. */
export function cancelRunsElsewhere(path: string) {
  running.filter((r) => r.path !== path).forEach((r) => r.controller.abort());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useRunning = () =>
  useSyncExternalStore(
    subscribe,
    () => running.length > 0,
    () => false,
  );

/** Whether a run had to be sent again because the connection dropped. */
export const useResent = () =>
  useSyncExternalStore(
    subscribe,
    () => running.some((r) => r.resent),
    () => false,
  );
