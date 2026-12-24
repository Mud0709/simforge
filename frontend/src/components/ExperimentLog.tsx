"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  ApiError,
  type Lab,
  type LoggedRun,
  type ReplayRequest,
  type ReplayResponse,
  deleteExperiment,
  exportUrl,
  labelExperiment,
  listExperiments,
  replayExperiment,
  type Recipe,
} from "@/lib/api/client";
import { fileToBase64 } from "@/lib/quant/upload";
import { NAME_MAX, NOTE_MAX } from "@/lib/runs/labels";
import { reopenLink, runName } from "@/lib/runs/pages";
import { parseRecipeJson } from "./RecipeEditor";

/** Runs fetched at a time. A shorter page means there are no more. */
export const PAGE_SIZE = 50;

type Editing = { runId: string; name: string; note: string; error: string | null };

const VERDICT_LABEL: Record<ReplayResponse["verdict"], string> = {
  identical: "Identical",
  within_tolerance: "Within tolerance",
  differs: "Differs",
};

type ReplayState =
  | { status: "running" }
  | { status: "done"; result: ReplayResponse }
  | { status: "failed"; message: string };

/** The verdict of one replay, in words. */
function ReplayOutcome({ state }: { state: ReplayState }) {
  if (state.status === "running") return <p className="note">Replaying…</p>;
  if (state.status === "failed")
    return (
      <p className="api-error" role="alert">
        {state.message}
      </p>
    );
  const r = state.result;
  const d = r.largest_difference;
  return (
    <div className="replay-outcome" data-verdict={r.verdict}>
      <p>
        <strong>{VERDICT_LABEL[r.verdict]}.</strong> {r.explanation}
      </p>
      {d && (
        <p className="note">
          Largest difference: <code>{d.field}</code> {String(d.original)} → {String(d.replay)}
          {d.within_tolerance ? " (within its tolerance)" : " (outside its tolerance)"}.
        </p>
      )}
      {!r.environment_matches && (
        <p className="note">
          Environment differs: {r.environment_differences.map((e) => e.key).join(", ")}.
        </p>
      )}
    </div>
  );
}

/** When a run was made, in the reader's own time zone: "22 Dec 2026, 21:11". */
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const LABS: { id: Lab | null; label: string }[] = [
  { id: null, label: "All" },
  { id: "physics", label: "Physics" },
  { id: "economy", label: "Economics" },
  { id: "quant", label: "Quant" },
];

export function ExperimentLog() {
  const [lab, setLab] = useState<Lab | null>(null);
  const [runs, setRuns] = useState<LoggedRun[] | null>(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  // Bumped on every lab choice, so a reply for an earlier choice is recognised and dropped.
  const labChoice = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [recipeReplay, setRecipeReplay] = useState<{
    runId: string;
    text: string;
    file: File | null;
    error: string | null;
  } | null>(null);
  const [saveReplays, setSaveReplays] = useState(false);
  const [replays, setReplays] = useState<Record<string, ReplayState>>({});
  const [editing, setEditing] = useState<Editing | null>(null);

  const [deleting, setDeleting] = useState<{ runId: string; error: string | null } | null>(null);
  const [deleted, setDeleted] = useState("");
  const list = useRef<HTMLDivElement>(null);

  async function remove(runId: string) {
    try {
      await deleteExperiment(runId);
    } catch (err) {
      const error = err instanceof ApiError ? err.message : "Could not delete the run.";
      setDeleting({ runId, error });
      return;
    }
    const at = runs?.findIndex((r) => r.run_id === runId) ?? 0;
    flushSync(() => {
      setDeleting(null);
      setDeleted(`Run ${runId.slice(0, 8)} is deleted.`);
      setRuns((prev) => prev?.filter((r) => r.run_id !== runId) ?? prev);
    });
    // The button that was pressed is gone: carry on from the run that took its place.
    const left = list.current?.querySelectorAll<HTMLElement>(".delete-run") ?? [];
    (left[Math.min(at, left.length - 1)] ?? list.current)?.focus();
  }

  /** Closes the question and goes back to the button that opened it. */
  function keep(runId: string) {
    const at = runs?.findIndex((r) => r.run_id === runId) ?? 0;
    flushSync(() => setDeleting(null));
    list.current?.querySelectorAll<HTMLElement>(".delete-run")[at]?.focus();
  }

  async function saveLabels(edit: Editing) {
    try {
      const updated = await labelExperiment(edit.runId, { name: edit.name, note: edit.note });
      setRuns((prev) => prev?.map((r) => (r.run_id === updated.run_id ? updated : r)) ?? prev);
      setEditing(null);
    } catch (err) {
      setEditing({
        ...edit,
        error: err instanceof ApiError ? err.message : "Could not save the name.",
      });
    }
  }

  async function replay(run: LoggedRun, file?: File, recipe?: Recipe) {
    const set = (state: ReplayState) => setReplays((prev) => ({ ...prev, [run.run_id]: state }));
    set({ status: "running" });
    try {
      const body: ReplayRequest = { save_experiment: saveReplays };
      if (file) body.dataset = { content_base64: await fileToBase64(file) };
      if (recipe) body.recipe = recipe;
      set({ status: "done", result: await replayExperiment(run.run_id, body) });
    } catch (err) {
      set({
        status: "failed",
        message: err instanceof ApiError ? err.message : "Could not replay this run.",
      });
    }
  }

  const fail = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : "Unexpected error");

  // The first page of the chosen lab. State is set only when the reply arrives, and a reply
  // for a lab that is no longer chosen is dropped.
  useEffect(() => {
    let current = true;
    listExperiments({ lab: lab ?? undefined, limit: PAGE_SIZE })
      .then((page) => {
        if (!current) return;
        setRuns(page);
        setMore(page.length === PAGE_SIZE);
      })
      .catch((err: unknown) => current && fail(err));
    return () => {
      current = false;
    };
  }, [lab]);

  function chooseLab(next: Lab | null) {
    if (next === lab) return; // the effect would not run again, leaving "Loading…" forever
    labChoice.current += 1; // a "Load more" still in flight is for the old lab: drop it
    setLab(next);
    setRuns(null);
    setMore(false);
    setLoading(false);
    setError(null);
  }

  async function loadMore() {
    const choice = labChoice.current;
    setLoading(true);
    try {
      const page = await listExperiments({
        lab: lab ?? undefined,
        limit: PAGE_SIZE,
        offset: runs?.length ?? 0,
      });
      if (choice !== labChoice.current) return;
      // Runs saved since the first page push older ones down, so a page can repeat some.
      setRuns((prev) => {
        const listed = new Set((prev ?? []).map((r) => r.run_id));
        return [...(prev ?? []), ...page.filter((r) => !listed.has(r.run_id))];
      });
      setMore(page.length === PAGE_SIZE);
    } catch (err) {
      if (choice === labChoice.current) fail(err);
    } finally {
      if (choice === labChoice.current) setLoading(false);
    }
  }

  return (
    <div className="card" ref={list} tabIndex={-1}>
      <p className="sr-only" aria-live="polite">
        {deleted}
      </p>
      <div className="log-bar">
        <div className="lab-filter choices" role="group" aria-label="Show runs from">
          {LABS.map((l) => (
            <button
              key={l.label}
              type="button"
              aria-pressed={lab === l.id}
              onClick={() => chooseLab(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={saveReplays}
            onChange={(e) => setSaveReplays(e.target.checked)}
          />
          Save each replay as a new run
        </label>
      </div>
      {error && (
        <p className="api-error" role="alert">
          {error}
        </p>
      )}
      {runs === null ? (
        error ? null : (
          <p className="note">Loading…</p>
        )
      ) : runs.length === 0 ? (
        <p className="empty">
          No saved runs here yet. Run any physics or economics page and it will show up.
        </p>
      ) : (
        <div className="table-scroll">
          <table className="experiment-log">
            <thead>
              <tr>
                <th scope="col">Page</th>
                <th scope="col">Result</th>
                <th scope="col">When</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <Fragment key={r.run_id}>
                  <tr>
                    <td>
                      <strong>{runName(r.model_id)}</strong>
                    </td>
                    <td>
                      {r.name && <strong className="run-name">{r.name}</strong>}
                      <span className="run-result">{r.headline}</span>
                      {r.note && <span className="check-kind run-note">{r.note}</span>}
                      {r.replay_of && (
                        <span className="check-kind">replay of {r.replay_of.slice(0, 8)}</span>
                      )}
                    </td>
                    <td>
                      <time dateTime={r.created_at} title={`Run ${r.run_id}`}>
                        {when(r.created_at)}
                      </time>
                    </td>
                    <td>
                      <div className="actions-inner">
                        {reopenLink(r.model_id, r.run_id) && (
                          <a className="button secondary" href={reopenLink(r.model_id, r.run_id)!}>
                            Open
                          </a>
                        )}
                        <button
                          type="button"
                          className="link"
                          onClick={() =>
                            setEditing({
                              runId: r.run_id,
                              name: r.name ?? "",
                              note: r.note ?? "",
                              error: null,
                            })
                          }
                        >
                          {r.name || r.note ? "Edit name" : "Add a name"}
                        </button>
                        {r.replay_needs_recipe ? (
                          <button
                            type="button"
                            className="link"
                            disabled={replays[r.run_id]?.status === "running"}
                            onClick={() =>
                              setRecipeReplay({
                                runId: r.run_id,
                                text: "",
                                file: null,
                                error: null,
                              })
                            }
                          >
                            Replay with recipe…
                          </button>
                        ) : r.replay_needs_file ? (
                          <label className="link">
                            Replay with file
                            <input
                              type="file"
                              accept=".csv,text/csv,text/plain"
                              className="sr-only"
                              // Choosing the same file twice is otherwise no change at all.
                              onClick={(e) => (e.currentTarget.value = "")}
                              disabled={replays[r.run_id]?.status === "running"}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void replay(r, file);
                              }}
                            />
                          </label>
                        ) : (
                          <button
                            type="button"
                            className="link"
                            disabled={replays[r.run_id]?.status === "running"}
                            onClick={() => void replay(r)}
                          >
                            Replay
                          </button>
                        )}
                        {/* Model and run id only: labels never go in a file name. */}
                        <a
                          href={exportUrl(r)}
                          download={`${r.model_id}_${r.run_id.slice(0, 8)}.json`}
                        >
                          Export JSON
                        </a>
                        <button
                          type="button"
                          className="link delete-run"
                          onClick={() => setDeleting({ runId: r.run_id, error: null })}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                  {deleting?.runId === r.run_id && (
                    <tr className="replay-row">
                      <td colSpan={4}>
                        <div
                          className="confirm-delete"
                          role="group"
                          aria-label={`Delete run ${r.run_id.slice(0, 8)}`}
                        >
                          <p>Delete this run? It can&rsquo;t be brought back.</p>
                          <button type="button" onClick={() => void remove(r.run_id)}>
                            Delete run
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            // Where a second press of Enter by accident does no harm.
                            autoFocus
                            onClick={() => keep(r.run_id)}
                          >
                            Keep it
                          </button>
                          {deleting.error && (
                            <p className="api-error" role="alert">
                              {deleting.error}
                            </p>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                  {recipeReplay?.runId === r.run_id && (
                    <tr className="replay-row">
                      <td colSpan={4}>
                        <form
                          className="label-form"
                          aria-label={`Recipe replay for run ${r.run_id.slice(0, 8)}`}
                          onSubmit={(e) => {
                            e.preventDefault();
                            let recipe: Recipe;
                            try {
                              recipe = { steps: parseRecipeJson(recipeReplay.text) };
                            } catch (err) {
                              setRecipeReplay({
                                ...recipeReplay,
                                error: err instanceof Error ? err.message : "Not valid JSON.",
                              });
                              return;
                            }
                            if (r.replay_needs_file && !recipeReplay.file) {
                              setRecipeReplay({ ...recipeReplay, error: "Choose the same file." });
                              return;
                            }
                            setRecipeReplay(null);
                            void replay(r, recipeReplay.file ?? undefined, recipe);
                          }}
                        >
                          <p className="note">
                            Recipes aren&rsquo;t saved, because they can hold values from your file.
                            Paste the same recipe here. It only runs if it matches the original.
                          </p>
                          <label className="field">
                            <span>Recipe JSON</span>
                            <textarea
                              rows={5}
                              value={recipeReplay.text}
                              onChange={(e) =>
                                setRecipeReplay({ ...recipeReplay, text: e.target.value })
                              }
                            />
                          </label>
                          {r.replay_needs_file && (
                            <label className="field">
                              <span>The same file</span>
                              <input
                                type="file"
                                accept=".csv,text/csv,text/plain"
                                onChange={(e) =>
                                  setRecipeReplay({
                                    ...recipeReplay,
                                    file: e.target.files?.[0] ?? null,
                                  })
                                }
                              />
                            </label>
                          )}
                          {recipeReplay.error && (
                            <p className="api-error" role="alert">
                              {recipeReplay.error}
                            </p>
                          )}
                          <button type="submit">Replay</button>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => setRecipeReplay(null)}
                          >
                            Cancel
                          </button>
                        </form>
                      </td>
                    </tr>
                  )}
                  {editing?.runId === r.run_id && (
                    <tr className="replay-row">
                      <td colSpan={4}>
                        <form
                          className="label-form"
                          aria-label={`Name and note for run ${r.run_id.slice(0, 8)}`}
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveLabels(editing);
                          }}
                        >
                          <div className="field">
                            <label htmlFor={`name-${r.run_id}`}>Name</label>
                            <input
                              id={`name-${r.run_id}`}
                              type="text"
                              maxLength={NAME_MAX}
                              value={editing.name}
                              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`note-${r.run_id}`}>Note</label>
                            <textarea
                              id={`note-${r.run_id}`}
                              rows={2}
                              maxLength={NOTE_MAX}
                              value={editing.note}
                              onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                            />
                          </div>
                          <p className="note">
                            A name helps you find a run later. It doesn&rsquo;t change the results.
                          </p>
                          <button type="submit">Save</button>{" "}
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => setEditing(null)}
                          >
                            Cancel
                          </button>
                          {editing.error && (
                            <p className="api-error" role="alert">
                              {editing.error}
                            </p>
                          )}
                        </form>
                      </td>
                    </tr>
                  )}
                  {replays[r.run_id] && (
                    <tr className="replay-row">
                      <td colSpan={4}>
                        <ReplayOutcome state={replays[r.run_id]!} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {more && (
        <button
          type="button"
          className="secondary"
          disabled={loading}
          onClick={() => void loadMore()}
        >
          Load more
        </button>
      )}
    </div>
  );
}
