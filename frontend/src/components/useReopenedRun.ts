"use client";

import { useEffect, useState } from "react";

import { ApiError, type LoggedRun, getExperiment } from "@/lib/api/client";
import { useQuantData } from "@/lib/quant/dataset";

/**
 * If the page was opened with `?run=<id>`, fetch that run and hand it to `apply` (which fills
 * the form). Nothing is run: the user presses Run. Returns a note to show, or an error if the
 * run is missing or belongs to another model. Runs of `elsewhere` (models another section of
 * the same page reopens) are left to that section, silently; such a section passes
 * `reportFailures: false` so a missing run is reported once, by the page's first section.
 *
 * The Quant pages send the user to the dataset page to choose the file again, and coming back
 * has no `?run`. So the reopened run is kept beside the dataset (in memory) and applied again.
 */
export function useReopenedRun(
  modelIds: readonly string[],
  apply: (run: LoggedRun) => string | void,
  elsewhere: readonly string[] = [],
  reportFailures = true,
): { note: string | null; error: string | null; forget: () => void } {
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { reopened, setReopened } = useQuantData();

  useEffect(() => {
    const runId = new URLSearchParams(window.location.search).get("run");
    const kept = reopened !== null && modelIds.includes(reopened.model_id) ? reopened : null;
    if (!runId && !kept) return;
    let current = true;
    (runId ? getExperiment(runId) : Promise.resolve(kept as LoggedRun))
      .then((run) => {
        if (!current || elsewhere.includes(run.model_id)) return;
        const shortId = run.run_id.slice(0, 8);
        if (!modelIds.includes(run.model_id)) {
          setError(
            `Run ${shortId} is a ${run.model_id} run, which this page does not show. ` +
              "Open it from the experiment log.",
          );
          return;
        }
        const extra = apply(run);
        setReopened(run);
        setNote(
          `Loaded the inputs of run ${shortId} (saved ` +
            `${run.created_at.slice(0, 16).replace("T", " ")} UTC). Press Run to compute it ` +
            `again.${extra ? ` ${extra}` : ""}`,
        );
      })
      .catch((err: unknown) => {
        if (current && reportFailures)
          setError(err instanceof ApiError ? err.message : "Unexpected error");
      });
    return () => {
      current = false;
    };
    // Reads the URL once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Call once the run has been computed again: later visits to the page start fresh. */
  function forget() {
    if (reopened !== null && modelIds.includes(reopened.model_id)) setReopened(null);
  }

  return { note, error, forget };
}
