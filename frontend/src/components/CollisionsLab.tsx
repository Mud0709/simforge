"use client";

import { type FormEvent, type KeyboardEvent, useEffect, useState } from "react";

import {
  ApiError,
  type LinePreset,
  type LineResponse,
  type LoggedRun,
  listCollisionPresets,
  simulateCollisionsLine,
} from "@/lib/api/client";
import {
  BLOCK_FIELDS,
  BLOCK_KEYS,
  type BlockKey,
  LINE_FIELDS,
  MAX_BLOCKS,
  WALL_FIELD,
  toFormValues,
  toLineRequest,
} from "@/lib/collisions/fields";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import {
  CollisionsAssumptions,
  CollisionsCharts,
  CollisionsSummary,
  CollisionsValidation,
} from "./CollisionsResults";
import { NumberField } from "./NumberField";
import { ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { DiscsLab } from "./DiscsLab";
import { CollisionScene } from "./animation/CollisionScene";
import { setRefParam, useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";

const LINE_MODEL = "physics.collisions.line";
const DISCS_MODEL = "physics.collisions.discs";
/** The page shows both views; a reopened run picks the view from its model id (plan D11). */
const PAGE_MODELS = [LINE_MODEL, DISCS_MODEL] as const;
const LINE_MODELS = [LINE_MODEL] as const;
const WALLS = [WALL_FIELD("left_wall", "Left wall"), WALL_FIELD("right_wall", "Right wall")];
const INITIAL = toFormValues({});

type BlockRow = Record<BlockKey, string>;
type View = "line" | "discs";
const VIEWS = [
  ["line", "On a line"],
  ["discs", "Discs in a box"],
] as const satisfies readonly (readonly [View, string])[];
type Reopened = { note: string | null; error: string | null };

const SENTENCE_FIELDS = [...LINE_FIELDS, ...Object.values(BLOCK_FIELDS)];

/** The collisions page: a switch between blocks on a line (4.1) and discs in a box (4.2). */
export function CollisionsLab() {
  const [view, setView] = useState<View>("line");
  const [run, setRun] = useState<LoggedRun | null>(null);
  const reopened = useReopenedRun(PAGE_MODELS, (r) => {
    setView(r.model_id === DISCS_MODEL ? "discs" : "line");
    setRun(r);
  });
  const isLine = !run || run.model_id === LINE_MODEL;
  const choose = (next: View) => {
    if (next === view) return;
    // A pinned reference belongs to the other view's model: drop it rather than recompute it
    // there as an "other model" run.
    setRefParam(null);
    setView(next);
  };
  // ARIA radio group: one tab stop (the checked radio); arrow keys move and select.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const i = (VIEWS.findIndex(([v]) => v === view) + step + VIEWS.length) % VIEWS.length;
    choose(VIEWS[i]![0]);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[i]?.focus();
  };
  return (
    <>
      <div className="presets" role="radiogroup" aria-label="View" onKeyDown={onKeyDown}>
        {VIEWS.map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={view === v}
            tabIndex={view === v ? 0 : -1}
            onClick={() => choose(v)}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Only the view shown is mounted (the two forms share field labels), so switching
          starts that view afresh (or from the reopened run, for that run's own view). */}
      {view === "line" ? (
        <LineLab
          key={isLine ? run?.run_id : undefined}
          reopenedRun={isLine ? run : null}
          reopened={isLine ? reopened : null}
        />
      ) : (
        <DiscsLab
          key={isLine ? undefined : run?.run_id}
          reopenedRun={isLine ? null : run}
          reopened={isLine ? undefined : reopened}
        />
      )}
    </>
  );
}

function LineLab({
  reopenedRun,
  reopened,
}: {
  reopenedRun: LoggedRun | null;
  reopened: Reopened | null;
}) {
  // A reopened run's inputs fill the form; the page remounts this view for each run.
  const [init] = useState(() =>
    reopenedRun ? toFormValues(reopenedRun.inputs as Parameters<typeof toFormValues>[0]) : INITIAL,
  );
  const [values, setValues] = useState<Record<string, string>>(init.values);
  const [blocks, setBlocks] = useState<BlockRow[]>(init.blocks);
  const [presets, setPresets] = useState<LinePreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<LineResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([values, blocks]);
  const referenceRun = useReferenceRun();

  useEffect(() => {
    let current = true;
    listCollisionPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const load = (r: Parameters<typeof toFormValues>[0]) => {
    const f = toFormValues(r);
    setPresetNote(null);
    setValues(f.values);
    setBlocks(f.blocks);
  };

  const fieldErrors = Object.fromEntries(
    LINE_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  for (const w of WALLS) {
    const raw = values[w.name] ?? "";
    fieldErrors[w.name] = raw.trim() === "" ? null : validateField(w, raw);
  }
  const blockErrors = blocks.map((b) =>
    Object.fromEntries(BLOCK_KEYS.map((k) => [k, validateField(BLOCK_FIELDS[k], b[k])])),
  );
  const hasErrors =
    Object.values(fieldErrors).some((e) => e !== null) ||
    blockErrors.some((row) => Object.values(row).some((e) => e !== null));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(await simulateCollisionsLine(toLineRequest(values, blocks)));
      setResultKey(key);
    } catch (err) {
      // The server checks the gaps, the walls and the work budget and says what to change.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={f.name}
      field={f}
      value={values[f.name] ?? ""}
      error={touched ? (fieldErrors[f.name] ?? null) : null}
      onChange={(v) => {
        setPresetNote(null);
        setValues((prev) => ({ ...prev, [f.name]: v }));
      }}
    />
  );

  // Any edit makes the preset's note out of date.
  const editBlocks = (change: (prev: BlockRow[]) => BlockRow[]) => {
    setPresetNote(null);
    setBlocks(change);
  };

  const setCell = (row: number, k: BlockKey, v: string) =>
    editBlocks((prev) => prev.map((b, j) => (j === row ? { ...b, [k]: v } : b)));

  const addBlock = () =>
    editBlocks((prev) => {
      const last = prev[prev.length - 1];
      const x0 = last ? Number(last.x0) + Number(last.width) + 1 : 0;
      return [
        ...prev,
        { mass: "1", width: "1", x0: String(Number.isFinite(x0) ? x0 : 0), v0: "0" },
      ];
    });

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened?.note && <p className="note">{reopened.note}</p>}
      {reopened?.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      {presets.length > 0 && (
        <div className="presets" role="group" aria-label="Presets">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                load(p.request);
                setPresetNote(p.note);
              }}
            >
              {p.id.replaceAll("_", " ")}
            </button>
          ))}
        </div>
      )}
      {presetNote && <p className="note">{presetNote}</p>}
      <fieldset>
        <legend>Blocks (left to right, not touching)</legend>
        {blocks.map((b, row) => (
          <fieldset key={row} aria-label={`Block ${row + 1}`}>
            <legend>Block {row + 1}</legend>
            {BLOCK_KEYS.map((k) => (
              <NumberField
                key={k}
                idPrefix={`b${row + 1}-`}
                field={BLOCK_FIELDS[k]}
                value={b[k]}
                error={touched ? (blockErrors[row]?.[k] ?? null) : null}
                onChange={(v) => setCell(row, k, v)}
              />
            ))}
            {blocks.length > 1 && (
              <button
                type="button"
                onClick={() => editBlocks((prev) => prev.filter((_, j) => j !== row))}
              >
                Remove block {row + 1}
              </button>
            )}
          </fieldset>
        ))}
        {blocks.length < MAX_BLOCKS && (
          <button type="button" onClick={addBlock}>
            Add a block
          </button>
        )}
      </fieldset>
      <fieldset>
        <legend>Walls (empty for none)</legend>
        {WALLS.map(field)}
      </fieldset>
      <fieldset>
        <legend>Collisions and run</legend>
        {LINE_FIELDS.map(field)}
      </fieldset>
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  return (
    <Workspace
      tryThis={TRY_THIS.collisions}
      fields={SENTENCE_FIELDS}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run simulation"}
        </button>
      }
      parameters={form}
      result={result}
      previous={previous}
      status={runStatus(status, result)}
      staleNote={result && resultKey !== currentKey ? STALE_INPUTS_NOTE : null}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} modelIds={LINE_MODELS} />
        )
      }
      scene={
        result && (
          <CollisionScene
            key={result.metadata.run_id}
            t={result.samples.t}
            x={result.samples.x}
            v={result.samples.v}
            widths={result.blocks.map((b) => b.width)}
            leftWall={result.left_wall ?? null}
            rightWall={result.right_wall ?? null}
            eventTimes={result.events.map((e) => e.t)}
            eventsTotal={result.events_total}
            framesSkipCollisions={result.frames_skip_collisions}
          />
        )
      }
      visualisation={result && <CollisionsCharts result={result} />}
      results={result && <CollisionsSummary result={result} />}
      assumptions={result && <CollisionsAssumptions result={result} />}
      validation={result && <CollisionsValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a preset or set the blocks, then run. The position-time diagram, momentum and " +
          "energy, and an animation of the blocks appear here.",
        results:
          "The number of collisions, why the run stopped, the momentum and energy bookkeeping " +
          "and the table of collisions.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks that momentum and energy balance, that no blocks overlap, and that " +
          "the centre of mass keeps its velocity at each collision between blocks.",
      }}
    />
  );
}
