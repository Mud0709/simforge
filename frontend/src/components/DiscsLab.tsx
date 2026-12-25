"use client";

import { type FormEvent, type ReactNode, useEffect, useState } from "react";

import { DISCS_LESSON } from "@/lib/lessons/labPhysics";
import { flatRows, pick, takeRows } from "@/lib/lessons/rows";
import {
  ApiError,
  type DiscsPreset,
  type DiscsResponse,
  type LoggedRun,
  listDiscsPresets,
  simulateCollisionsDiscs,
} from "@/lib/api/client";
import {
  DISC_FIELDS,
  DISC_KEYS,
  DISCS_FIELDS,
  type DiscKey,
  MAX_DISCS,
  toDiscsFormValues,
  toDiscsRequest,
} from "@/lib/collisions/discs_fields";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { removeRow } from "@/lib/workspace/keepFocus";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { DiscsAssumptions, DiscsCharts, DiscsSummary, DiscsValidation } from "./DiscsResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { DiscScene } from "./animation/DiscScene";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

const MODELS = ["physics.collisions.discs"] as const;
const INITIAL = toDiscsFormValues({});

type DiscRow = Record<DiscKey, string>;

interface Props {
  /** A saved discs run to load (reopened by the page), and the page's note or error about it. */
  reopenedRun: LoggedRun | null;
  reopened: { note: ReactNode; error: string | null };
}

const SENTENCE_FIELDS = [...DISCS_FIELDS, ...Object.values(DISC_FIELDS)];

const flat = (f: { values: Record<string, string>; discs: DiscRow[]; rest: boolean }) => ({
  ...f.values,
  ...flatRows("d", f.discs),
  rest: String(f.rest),
});

/** Discs in a box (roadmap 4.2). A reopened run remounts the form with its inputs. */
export function DiscsLab() {
  const [run, setRun] = useState<LoggedRun | null>(null);
  const reopened = useReopenedRun(MODELS, (r) => setRun(r));
  return <DiscsForm key={run?.run_id} reopenedRun={run} reopened={reopened} />;
}

function DiscsForm({ reopenedRun, reopened }: Props) {
  // A reopened run's inputs fill the form; the page remounts this view for each run.
  const [init] = useState(() =>
    reopenedRun
      ? // A run saved before the resting rule existed did without it.
        toDiscsFormValues({
          jam_rule: "none",
          ...(reopenedRun.inputs as Parameters<typeof toDiscsFormValues>[0]),
        })
      : INITIAL,
  );
  const [values, setValues] = useState<Record<string, string>>(init.values);
  const [discs, setDiscs] = useState<DiscRow[]>(init.discs);
  const [rest, setRest] = useState(init.rest);
  const [presets, setPresets] = useState<DiscsPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<DiscsResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([values, discs, rest]);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("physics.collisions.discs", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  useEffect(() => {
    let current = true;
    listDiscsPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const load = (r: Parameters<typeof toDiscsFormValues>[0]) => {
    const f = toDiscsFormValues(r);
    setPresetNote(null);
    setValues(f.values);
    setDiscs(f.discs);
    setRest(f.rest);
  };

  const fieldErrors = Object.fromEntries(
    DISCS_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const discErrors = discs.map((d) =>
    Object.fromEntries(DISC_KEYS.map((k) => [k, validateField(DISC_FIELDS[k], d[k])])),
  );
  const hasErrors =
    Object.values(fieldErrors).some((e) => e !== null) ||
    discErrors.some((row) => Object.values(row).some((e) => e !== null));

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: DISCS_LESSON,
    defaults: flat(INITIAL),
    values: flat({ values, discs, rest }),
    fill: (v) => {
      const [rows, others] = takeRows<DiscRow>("d", v);
      setDiscs(rows);
      setValues((prev) => pick(others, prev));
      setRest(v.rest === "true");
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
        await simulateCollisionsDiscs({
          ...toDiscsRequest(values, discs, rest),
          ...lesson.unsaved,
        }),
      );
      setResultKey(key);
    } catch (err) {
      // The server checks the box, the gaps and the work budget and says what to change.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={f.name}
      idPrefix="d-"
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
  const editDiscs = (change: (prev: DiscRow[]) => DiscRow[]) => {
    setPresetNote(null);
    setDiscs(change);
  };

  const setCell = (row: number, k: DiscKey, v: string) =>
    editDiscs((prev) => prev.map((d, j) => (j === row ? { ...d, [k]: v } : d)));

  const addDisc = () =>
    editDiscs((prev) => [
      ...prev,
      // A small disc near the box's centre, at rest; the server refuses it if it overlaps.
      {
        mass: "1",
        radius: "0.2",
        x0: String(Number(values.box_width) / 2 || 1),
        y0: String(Number(values.box_height) / 2 || 1),
        vx0: "0",
        vy0: "0",
      },
    ]);

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>Discs (centres inside the box, not touching)</legend>
        {discs.map((d, row) => (
          <fieldset key={row} aria-label={`Disc ${row + 1}`}>
            <legend>Disc {row + 1}</legend>
            {DISC_KEYS.map((k) => (
              <NumberField
                key={k}
                idPrefix={`d${row + 1}-`}
                field={DISC_FIELDS[k]}
                value={d[k]}
                error={touched ? (discErrors[row]?.[k] ?? null) : null}
                onChange={(v) => setCell(row, k, v)}
              />
            ))}
            {discs.length > 1 && (
              <button
                type="button"
                onClick={(e) =>
                  removeRow(e.currentTarget, () =>
                    editDiscs((prev) => prev.filter((_, j) => j !== row)),
                  )
                }
              >
                Remove disc {row + 1}
              </button>
            )}
          </fieldset>
        ))}
        {discs.length < MAX_DISCS && (
          <button type="button" onClick={addDisc}>
            Add a disc
          </button>
        )}
      </fieldset>
      <fieldset>
        <legend>Box, collisions and run</legend>
        {DISCS_FIELDS.map(field)}
        <label className="checkbox">
          <input
            type="checkbox"
            checked={rest}
            onChange={(e) => {
              setPresetNote(null);
              setRest(e.target.checked);
            }}
          />
          Jammed discs come to rest
        </label>
        <p className="note">
          Off: discs squeezed against a wall keep colliding until the event cap.
        </p>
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
      tryThis={TRY_THIS.discs}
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
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={
        result && (
          <DiscScene
            key={result.metadata.run_id}
            t={result.samples.t}
            x={result.samples.x}
            y={result.samples.y}
            vx={result.samples.vx}
            vy={result.samples.vy}
            radii={result.discs.map((d) => d.radius)}
            boxWidth={result.box_width}
            boxHeight={result.box_height}
            eventTimes={result.events.map((e) => e.t)}
            eventsTotal={result.events_total}
            framesSkipCollisions={result.frames_skip_collisions}
          />
        )
      }
      visualisation={result && <DiscsCharts result={result} />}
      results={result && <DiscsSummary result={result} />}
      assumptions={result && <DiscsAssumptions result={result} />}
      validation={result && <DiscsValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a preset or set the discs, then run. The discs move here, with graphs of their " +
          "paths, momentum and energy.",
        results:
          "Run it to see the momentum and energy before and after, and a table of the collisions.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks that momentum and energy balance, that no discs overlap, and that " +
          "momentum and angular momentum are unchanged at each collision between discs.",
      }}
    />
  );
}
