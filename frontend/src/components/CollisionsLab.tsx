"use client";

import { type FormEvent, type ReactNode, useEffect, useState } from "react";

import { LINE_LESSON } from "@/lib/lessons/labPhysics";
import { flatRows, takeRows } from "@/lib/lessons/rows";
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
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { removeRow } from "@/lib/workspace/keepFocus";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import {
  CollisionsAssumptions,
  CollisionsCharts,
  CollisionsSummary,
  CollisionsValidation,
} from "./CollisionsResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { CollisionScene, samplesToShow } from "./animation/CollisionScene";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

const LINE_MODELS = ["physics.collisions.line"] as const;
const WALLS = [WALL_FIELD("left_wall", "Left wall"), WALL_FIELD("right_wall", "Right wall")];
const INITIAL = toFormValues({});

type BlockRow = Record<BlockKey, string>;
type Reopened = { note: ReactNode; error: string | null };

const SENTENCE_FIELDS = [...LINE_FIELDS, ...Object.values(BLOCK_FIELDS)];

const flat = (f: { values: Record<string, string>; blocks: BlockRow[] }) => ({
  ...f.values,
  ...flatRows("b", f.blocks),
});

/** Blocks on a line (roadmap 4.1). A reopened run remounts the form with its inputs. */
export function CollisionsLab() {
  const [run, setRun] = useState<LoggedRun | null>(null);
  const reopened = useReopenedRun(LINE_MODELS, (r) => setRun(r));
  return <LineLab key={run?.run_id} reopenedRun={run} reopened={reopened} />;
}

/** The part of the motion the picture shows; the graphs always show all of it. */
function shownMotion({ samples, events, events_total, left_wall, right_wall }: LineResponse) {
  const open = left_wall == null || right_wall == null;
  // With more collisions than rows, the last one's time is not known.
  const last = events.length === events_total ? (events.at(-1)?.t ?? null) : null;
  const n = samplesToShow(samples.t, last, open);
  if (n === samples.t.length) return samples;
  const cut = (rows: readonly (readonly number[])[]) => rows.map((r) => r.slice(0, n));
  return {
    t: samples.t.slice(0, n),
    x: cut(samples.x),
    v: cut(samples.v),
    runsTo: samples.t.at(-1),
  };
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
  const [result, setResult] = useState<LineResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([values, blocks]);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("physics.collisions.line", currentKey, setResult, setResultKey);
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

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: LINE_LESSON,
    defaults: flat(INITIAL),
    values: flat({ values, blocks }),
    fill: (v) => {
      const [rows, rest] = takeRows<BlockRow>("b", v);
      setBlocks(rows);
      setValues(rest);
      setPresetNote(null);
    },
    result,
    stale,
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(
        await simulateCollisionsLine({ ...toLineRequest(values, blocks), ...lesson.unsaved }),
      );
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
                onClick={(e) =>
                  removeRow(e.currentTarget, () =>
                    editBlocks((prev) => prev.filter((_, j) => j !== row)),
                  )
                }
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
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            load(p.request);
            setPresetNote(p.note);
          },
        }))}
      />
      {presetNote && <p className="note">{presetNote}</p>}
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  return (
    <Workspace
      lesson={lesson}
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
      staleNote={stale ? STALE_INPUTS_NOTE : null}
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={LINE_MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={
        result && (
          <CollisionScene
            key={result.metadata.run_id}
            {...shownMotion(result)}
            widths={result.blocks.map((b) => b.width)}
            masses={result.blocks.map((b) => b.mass)}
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
          "Pick a preset or set the blocks, then run. The blocks move here, with graphs of their " +
          "position, momentum and energy.",
        results:
          "Run it to see the momentum and energy before and after, and a table of every collision.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks that momentum and energy balance, that no blocks overlap, and that " +
          "the centre of mass keeps its velocity at each collision between blocks.",
      }}
    />
  );
}
