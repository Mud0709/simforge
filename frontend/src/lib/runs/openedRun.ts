import { useSyncExternalStore } from "react";

import type { LoggedRun, RecomputedOutputs } from "@/lib/api/client";

/** Where the result of the saved run a page was opened on has got to. */
export type OpenedResult =
  | { status: "working" }
  /** `identical`: every digit matches the saved run; null when an old record can't tell. */
  | { status: "shown"; identical: boolean | null }
  | { status: "failed"; message: string }
  /** It needs a file or a recipe that is never stored, so only the reader can run it again. */
  | { status: "needs-data" };

/**
 * The saved run the page was opened on, once its settings are in the form. `useReopenedRun` fills
 * the form and `useStartingRun` shows the result; they can sit in different components, and this
 * is what passes between them.
 */
interface Opened {
  run: LoggedRun;
  result: OpenedResult;
}

let opened: Opened | null = null;
const listeners = new Set<() => void>();
const change = (next: Opened | null) => {
  opened = next;
  listeners.forEach((l) => l());
};

/** The form now holds this run's settings (null: the page was left). */
export const formHolds = (run: LoggedRun | null) =>
  change(
    run && {
      run,
      result:
        run.replay_needs_file || run.replay_needs_recipe
          ? { status: "needs-data" }
          : { status: "working" },
    },
  );

/** What became of the opened run's result. Ignored once another run was opened. */
export const resultOf = (run: LoggedRun, result: OpenedResult) => {
  if (opened?.run === run) change({ run, result });
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useOpenedRun = () =>
  useSyncExternalStore(
    subscribe,
    () => opened,
    () => null,
  );

/** What a page says about the result of the run it was opened on. */
export function resultNote(result: OpenedResult | undefined): string {
  switch (result?.status) {
    case "working":
      return "Working its result out again…";
    case "shown":
      if (result.identical === true)
        return "Its result was worked out again and is identical to the saved one.";
      if (result.identical === false)
        return (
          "Its result was worked out again. Not every digit matches the saved one, usually " +
          "because another computer did the sums. Replay in Experiments shows the difference."
        );
      return "Its result was worked out again. The saved record is too old to compare it with.";
    case "failed":
      return `Its result can't be shown: ${result.message}`;
    default:
      return "Press Run to compute it again.";
  }
}

/**
 * The recomputed response under the saved run's own id, so a name typed on the page goes on that
 * run and pinning it works after a reload. Only when every digit matches: otherwise it is a run
 * of its own, and says it isn't saved.
 */
export function asSaved({ original_run_id, digest_match, response }: RecomputedOutputs) {
  if (digest_match !== true) return response;
  return {
    ...response,
    metadata: { ...response.metadata, run_id: original_run_id, experiment_saved: true },
  };
}
