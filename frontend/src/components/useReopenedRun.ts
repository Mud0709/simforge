"use client";

import { runName } from "@/lib/runs/pages";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  ApiError,
  type LoggedRun,
  type ParseOptions,
  type SampleId,
  getExperiment,
} from "@/lib/api/client";
import { loadSample, useQuantData } from "@/lib/quant/dataset";
import { formHolds, resultNote, useOpenedRun } from "@/lib/runs/openedRun";

/** The built-in sample a Quant run used, when that is all it needs to be run again. */
function sampleOf(run: LoggedRun): { id: SampleId; options: ParseOptions } | null {
  const inputs = run.inputs as { options?: ParseOptions; recipe?: { steps: number } };
  const summary = run.summary as { source?: string; sample_id?: SampleId | null };
  if (summary.source !== "sample" || !summary.sample_id || inputs.recipe?.steps) return null;
  return { id: summary.sample_id, options: inputs.options ?? {} };
}

export type Reopened = {
  note: string | null;
  error: string | null;
  /** Call once the run has been computed again: later visits to the page start fresh. */
  forget: () => void;
  /** The saved run this page still holds, if any. */
  run: LoggedRun | null;
  /** Call when the data the run used has just been chosen: fills the form in from it again. */
  again: () => void;
};

/** A page's settings by name: each one's value and how to set it. */
export type FormState = Record<string, readonly [unknown, (value: never) => void]>;
const NO_FORM: FormState = {};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * If the page was opened with `?run=<id>`, fetch that run and hand it to `apply` (which fills
 * the form); `useStartingRun` then shows its result. Returns a note to show, or an error if the run
 * is missing or belongs to another model.
 *
 * The Quant pages send the user to the dataset page to choose the file again, and coming back
 * has no `?run`. So the reopened run is kept beside the dataset (in memory) and applied again,
 * and whatever the user has changed since (`form`) is put back on top of it.
 */
export function useReopenedRun(
  modelIds: readonly string[],
  apply: (run: LoggedRun) => string | void,
  form: FormState = NO_FORM,
): Reopened {
  const [note, setNote] = useState<{ start: string; end: string } | null>(null);
  const opened = useOpenedRun();
  const [error, setError] = useState<string | null>(null);
  const { dataset, setDataset, reopened, setReopened, editsRef } = useQuantData();
  // Loading a sample changes the dataset `apply` reads, so the newest one is called.
  const latestApply = useRef(apply);
  useEffect(() => {
    latestApply.current = apply;
  });
  // The run just applied, then the settings it gave: what differs from them is the user's own.
  const applied = useRef<string | null>(null);
  const given = useRef<{ runId: string; values: Record<string, unknown> } | null>(null);

  useEffect(() => {
    const runId = new URLSearchParams(window.location.search).get("run");
    const kept = reopened !== null && modelIds.includes(reopened.model_id) ? reopened : null;
    if (!runId && !kept) return;
    let current = true;
    (runId ? getExperiment(runId) : Promise.resolve(kept as LoggedRun))
      .then(async (run) => {
        if (!current) return;
        const shortId = run.run_id.slice(0, 8);
        if (!modelIds.includes(run.model_id)) {
          setError(
            `Run ${shortId} comes from the ${runName(run.model_id)} page, so it can't open here. ` +
              "Open it from Experiments.",
          );
          return;
        }
        // A run on one of SimForge's own samples can fetch it; only a file must be chosen again.
        // The dataset page picks its sample itself.
        const sample = run.model_id === "quant.dataset_profile" ? null : sampleOf(run);
        if (sample && dataset === null) {
          const chosen = await loadSample(sample.id, sample.options).catch(() => null);
          if (!current) return;
          if (chosen) flushSync(() => setDataset(chosen));
        }
        // At once, so the form already holds the settings when the result is asked for.
        const extra = flushSync(() => latestApply.current(run));
        applied.current = run.run_id;
        setReopened(run);
        setNote({
          start:
            `Loaded the inputs of run ${shortId} (saved ` +
            `${run.created_at.slice(0, 16).replace("T", " ")} UTC).`,
          end: extra ? ` ${extra}` : "",
        });
        if (runId) formHolds(run);
      })
      .catch((err: unknown) => {
        if (current) setError(err instanceof ApiError ? err.message : "Unexpected error");
      });
    return () => {
      current = false;
      formHolds(null);
    };
    // Reads the URL once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After every render: right after a run is applied, note what it gave and put the user's
  // changes back; from then on, keep whatever differs.
  useEffect(() => {
    const runId = applied.current;
    const values = Object.fromEntries(Object.entries(form).map(([k, [v]]) => [k, v]));
    if (runId !== null) {
      applied.current = null;
      given.current = { runId, values };
      const kept = editsRef.current?.runId === runId ? editsRef.current.changed : {};
      for (const [k, v] of Object.entries(kept)) form[k]?.[1](v as never);
    } else if (given.current) {
      const from = given.current;
      const changed = Object.fromEntries(
        Object.entries(values).filter(([k, v]) => !same(v, from.values[k])),
      );
      editsRef.current = { runId: from.runId, changed };
    }
  });

  const held = reopened !== null && modelIds.includes(reopened.model_id) ? reopened : null;

  function again() {
    if (!held) return;
    const extra = flushSync(() => latestApply.current(held));
    applied.current = held.run_id;
    setNote((was) => was && { ...was, end: extra ? ` ${extra}` : "" });
  }

  function forget() {
    given.current = null;
    editsRef.current = null;
    if (held) setReopened(null);
  }

  return {
    note: note && `${note.start} ${resultNote(opened?.result)}${note.end}`,
    error,
    forget,
    run: held,
    again,
  };
}
