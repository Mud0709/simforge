"use client";

import { runName } from "@/lib/runs/pages";
import { createElement, type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  ApiError,
  type LoggedRun,
  type ParseOptions,
  type SampleId,
  getExperiment,
} from "@/lib/api/client";
import { loadSample, useQuantData } from "@/lib/quant/dataset";
import { usedBy } from "@/lib/quant/reopen";
import { forgetKept, keptRun } from "@/lib/runs/keptRun";
import { linkFills, readSetup } from "@/lib/share/setup";
import { formHolds, resultNote, resultOf, useOpenedRun } from "@/lib/runs/openedRun";
import { KeptNote } from "./KeptNote";

/** The built-in sample a Quant run used, when that is all it needs to be run again. */
function sampleOf(run: LoggedRun): { id: SampleId; options: ParseOptions } | null {
  const inputs = run.inputs as { options?: ParseOptions; recipe?: { steps: number } };
  const summary = run.summary as { source?: string; sample_id?: SampleId | null };
  if (summary.source !== "sample" || !summary.sample_id || inputs.recipe?.steps) return null;
  return { id: summary.sample_id, options: inputs.options ?? {} };
}

export type Reopened = {
  note: ReactNode;
  error: string | null;
  /** Call once the run has been computed again: later visits to the page start fresh. */
  forget: () => void;
  /** The saved run this page still holds, if any. */
  run: LoggedRun | null;
  /** Call when the data the run used has just been chosen: fills the form in from it again. */
  again: () => void;
  /** Runs `fill`, which sets the form for other data: what the page fills in isn't an edit. */
  filling: <T>(fill: () => T) => T;
};

/** A page's settings by name: each one's value and how to set it. */
export type FormState = Record<string, readonly [unknown, (value: never) => void]>;
const NO_FORM: FormState = {};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * If the page was opened with `?setup=…`, a link that carries settings (`lib/share/setup.ts`), hand
 * them to `apply` and leave the run to the reader. If it was opened with `?run=<id>`, or a reload
 * brings its last run back, fetch that run and hand it to `apply` (which fills the form);
 * `useStartingRun` then shows its result. Returns a note to show, or an error if the run is missing
 * or belongs to another model.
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
  const [note, setNote] = useState<{ start: string; end: string; link?: true } | null>(null);
  // Set when a reload, and not the address, brought the run back.
  const [back, setBack] = useState(false);
  const opened = useOpenedRun();
  const [error, setError] = useState<string | null>(null);
  // A link's settings that broke off halfway: the form may hold some of them, so `LinkGuard` has to
  // start the page again.
  const [broken, setBroken] = useState<{ why: unknown } | null>(null);
  if (broken) throw broken.why;
  const { dataset, recipe, switchTo, reopened, setReopened, editsRef } = useQuantData();
  // Loading a sample changes the dataset `apply` reads, so the newest one is called.
  const latestApply = useRef(apply);
  useEffect(() => {
    latestApply.current = apply;
  });
  // The run just applied, then the settings it gave: what differs from them is the user's own.
  const applied = useRef<string | null>(null);
  const given = useRef<{ runId: string; values: Record<string, unknown> } | null>(null);
  // The settings at the last render, and whether the page itself is about to change some.
  const last = useRef<Record<string, unknown>>({});
  const isFilling = useRef(false);

  /** Fills the form in from a link that carries settings. The reader runs them. */
  function openLink(link: string) {
    const setup = readSetup(link);
    if (setup && !modelIds.includes(setup.model)) {
      setError(`This link is for the ${runName(setup.model)} page, so it can't open here.`);
      return;
    }
    if (!setup) {
      setError("This link is damaged, so the page opened on its usual settings.");
      return;
    }
    try {
      const { inputs, model: model_id } = setup;
      // Never saved, so it has only what a page fills its form in from.
      const run = { run_id: "link", model_id, inputs, summary: {} } as LoggedRun;
      linkFills();
      flushSync(() => void latestApply.current(run));
      setNote({
        start: "A link filled in these settings. Press Run to see what they do.",
        end: "",
        link: true,
      });
    } catch (why) {
      setBroken({ why });
    }
  }

  useEffect(() => {
    const address = new URLSearchParams(window.location.search);
    const asked = address.get("run");
    const runId = keptRun() ?? asked;
    const link = runId ? null : address.get("setup");
    if (link !== null) {
      let here = true;
      // After this effect, as a saved run's settings are: React can't flush inside one.
      void Promise.resolve().then(() => {
        if (here) openLink(link);
      });
      return () => {
        here = false;
      };
    }
    const isBack = runId !== asked;
    const kept = reopened !== null && modelIds.includes(reopened.model_id) ? reopened : null;
    if (!runId && !kept) return;
    let current = true;
    // Someone can change a setting or pick an example while the last run is still being fetched.
    // That is what they want now, so the last run no longer comes back over it.
    let theirs = false;
    const touched = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".ws-parameters, .bench-controls"))
        theirs = true;
    };
    const touches = ["input", "change", "click"] as const;
    if (isBack) touches.forEach((t) => document.addEventListener(t, touched, true));
    const settled = () => touches.forEach((t) => document.removeEventListener(t, touched, true));
    (runId ? getExperiment(runId) : Promise.resolve(kept as LoggedRun))
      .then(async (run) => {
        if (!current || theirs) return;
        settled();
        setBack(isBack);
        const shortId = run.run_id.slice(0, 8);
        if (!modelIds.includes(run.model_id)) {
          setError(
            `Run ${shortId} comes from the ${runName(run.model_id)} page, so it can't open here. ` +
              "Open it from Experiments.",
          );
          return;
        }
        // A run on one of SimForge's own samples can fetch it; only a file must be chosen again.
        // The dataset page picks its sample itself. Opening a run brings its own data with it, also
        // when other data was in use; coming back to one leaves the data as it was chosen.
        const sample = run.model_id === "quant.dataset_profile" ? null : sampleOf(run);
        const inPlace = dataset !== null && usedBy(run, dataset, recipe);
        let complete = !sample || inPlace;
        if (sample && (runId ? !inPlace : dataset === null)) {
          const chosen = await loadSample(sample.id, sample.options).catch(() => null);
          if (!current) return;
          if (chosen) complete = flushSync(() => switchTo(chosen)).length === 0;
        }
        // At once, so the form already holds the settings when the result is asked for.
        // `applied` comes first: the effect below reads it as soon as the form has changed.
        applied.current = run.run_id;
        const extra = flushSync(() => latestApply.current(run));
        setReopened(run);
        setNote({
          start:
            `Loaded the inputs of run ${shortId} (saved ` +
            `${run.created_at.slice(0, 16).replace("T", " ")} UTC).`,
          end: extra ? ` ${extra}` : "",
        });
        if (!runId) return;
        formHolds(run, complete);
        if (run.model_id === "quant.data.clean")
          resultOf(run, {
            status: "failed",
            message: "this page doesn't clean data. Press Apply recipe on the Clean page.",
          });
      })
      .catch((err: unknown) => {
        if (!current || theirs) return;
        if (isBack && err instanceof ApiError && err.status === 404) {
          // Deleted meanwhile: nothing to bring back, so the page opens on its defaults.
          forgetKept();
          window.location.reload();
          return;
        }
        setBack(isBack);
        setError(err instanceof ApiError ? err.message : "Unexpected error");
      });
    return () => {
      current = false;
      settled();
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
      if (isFilling.current)
        for (const k of Object.keys(values))
          if (!same(values[k], last.current[k])) from.values[k] = values[k];
      const changed = Object.fromEntries(
        Object.entries(values).filter(([k, v]) => !same(v, from.values[k])),
      );
      editsRef.current = { runId: from.runId, changed };
    }
    last.current = values;
  });

  const held = reopened !== null && modelIds.includes(reopened.model_id) ? reopened : null;

  function again() {
    if (!held) return;
    applied.current = held.run_id;
    const extra = flushSync(() => latestApply.current(held));
    setNote((was) => was && { ...was, end: extra ? ` ${extra}` : "" });
  }

  function forget() {
    given.current = null;
    editsRef.current = null;
    if (held) setReopened(null);
  }

  return {
    note: back
      ? opened?.result.status === "replaced"
        ? null
        : createElement(KeptNote, { result: opened?.result, lost: error !== null })
      : note && (note.link ? note.start : `${note.start} ${resultNote(opened?.result)}${note.end}`),
    error,
    forget,
    run: held,
    again,
    filling: (fill) => {
      isFilling.current = true;
      const filled = flushSync(fill);
      isFilling.current = false;
      return filled;
    },
  };
}
