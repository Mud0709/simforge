"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { ApiError, labelExperiment, type ModelResponse } from "@/lib/api/client";
import { NAME_MAX } from "@/lib/runs/labels";

type Run = Pick<ModelResponse, "metadata"> | null;
type Outcome = { runId: string; name: string; error?: string };

/**
 * A name for a run in Experiments. A name typed before a run goes on that run as soon as it is
 * saved; one typed afterwards goes on the run on screen, as soon as the box is left. The run itself
 * is never touched.
 */
export function RunName({
  run,
}: {
  /** The run on screen, or null when there is none or the settings have moved on. */
  run: Run;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const runId = run?.metadata.experiment_saved ? run.metadata.run_id : null;
  const seen = useRef(runId);
  const row = useRef<HTMLDivElement>(null);

  const save = useCallback(
    (to: string, name: string) =>
      labelExperiment(to, { name }).then(
        (labelled) => {
          setOutcome({ runId: to, name: labelled.name ?? name });
          setText("");
        },
        (err: unknown) => {
          const error = err instanceof ApiError ? err.message : "Could not save the name.";
          setOutcome({ runId: to, name, error });
        },
      ),
    [],
  );

  useEffect(() => {
    if (!runId || runId === seen.current) return;
    seen.current = runId;
    if (text.trim()) void save(runId, text.trim());
  }, [runId, text, save]);

  const ready = runId !== null && text.trim() !== "";
  const done = outcome && outcome.runId === runId ? outcome : null;
  return (
    <div ref={row} className="run-name-row">
      <label htmlFor={id}>Name this run</label>
      <input
        id={id}
        type="text"
        value={text}
        maxLength={NAME_MAX}
        placeholder="Optional"
        autoComplete="off"
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => {
          // The button does it itself. The rest of the page is reached by leaving the box.
          // Going to another window isn't leaving it: the box is then still the active one.
          if (document.activeElement === e.currentTarget) return;
          if (ready && !row.current?.contains(e.relatedTarget)) void save(runId, text.trim());
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault(); // inside a form, Enter would run the model
          if (ready) void save(runId, text.trim());
        }}
      />
      {ready && (
        <button type="button" className="secondary" onClick={() => void save(runId, text.trim())}>
          Save name
        </button>
      )}
      <p aria-live="polite" className={done?.error ? "api-error" : "note"}>
        {done?.error ?? (done && `Saved in Experiments as “${done.name}”.`)}
      </p>
    </div>
  );
}

/** The Quant pages' choice to keep a run, with a name for it once it is kept. */
export function SaveRun({
  save,
  onChange,
  run,
}: {
  save: boolean;
  onChange: (save: boolean) => void;
  run: Run;
}) {
  return (
    <div className="save-run">
      <label className="checkbox">
        <input type="checkbox" checked={save} onChange={(e) => onChange(e.target.checked)} />
        Save this run to Experiments. Your file&apos;s rows and column names aren&apos;t kept.
      </label>
      {save && <RunName run={run} />}
    </div>
  );
}
