"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";

import {
  ApiError,
  type FoundationsCollisionsPreset,
  type FoundationsCollisionsResponse,
  listFoundationsCollisionsPresets,
  simulateFoundationsCollisions,
} from "@/lib/api/client";
import { COLLISION_LESSONS } from "@/lib/lessons/ibOlder";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  CONTACT_FIELD,
  type CollisionKind,
  KINDS,
  SETUP_FIELDS,
  toCollisionsRequest,
  toSetupValues,
} from "@/lib/foundations/collisions/fields";
import { TRY_THIS_BY_CASE } from "@/lib/workspace/tryThis";
import {
  FoundationsCollisionsAssumptions,
  FoundationsCollisionsCharts,
  FoundationsCollisionsSummary,
  FoundationsCollisionsValidation,
  collisionScene,
} from "./FoundationsCollisionsResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["physics.foundations.collisions"] as const;

type Stored = { setup?: Record<string, unknown> & { kind?: CollisionKind }; contact_time?: number };

/** IB Foundations P3 (Track A2): momentum, impulse and collisions. */
export function FoundationsCollisionsLab() {
  const [kind, setKind] = useState<CollisionKind>("collision_1d");
  const [values, setValues] = useState<Record<string, string>>(() =>
    toSetupValues("collision_1d", {}),
  );
  const [contact, setContact] = useState(String(CONTACT_FIELD.default));
  const [presets, setPresets] = useState<FoundationsCollisionsPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<FoundationsCollisionsResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([kind, values, contact]);
  useStartingRun("physics.foundations.collisions", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const load = (r: Stored) => {
    const k = r.setup?.kind ?? "collision_1d";
    setKind(k);
    setValues(toSetupValues(k, r.setup ?? {}));
    setContact(String(r.contact_time ?? CONTACT_FIELD.default));
  };

  const reopened = useReopenedRun(MODELS, (run) => load(run.inputs as Stored));

  useEffect(() => {
    let current = true;
    listFoundationsCollisionsPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const fields = [...SETUP_FIELDS[kind], CONTACT_FIELD];
  const valueOf = (f: NumericFieldSpec) =>
    f.name === CONTACT_FIELD.name ? contact : (values[f.name] ?? "");
  const errors = Object.fromEntries(fields.map((f) => [f.name, validateField(f, valueOf(f))]));
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: COLLISION_LESSONS[kind],
    defaults: { ...toSetupValues(kind, {}), contact_time: String(CONTACT_FIELD.default) },
    values: { ...values, contact_time: contact },
    fill: (v) => {
      const { contact_time, ...setup } = v;
      setValues(setup);
      setContact(contact_time!);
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
        await simulateFoundationsCollisions({
          ...toCollisionsRequest(kind, values, contact),
          ...lesson.unsaved,
        }),
      );
      setResultKey(key);
    } catch (err) {
      // The server refuses bodies that never meet, or an output above its limit, and says why.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={`${kind}-${f.name}`}
      field={f}
      asked={lesson.asked === f.name}
      value={valueOf(f)}
      error={touched ? (errors[f.name] ?? null) : null}
      onChange={(v) => {
        setPresetNote(null);
        if (f.name === CONTACT_FIELD.name) setContact(v);
        else setValues((prev) => ({ ...prev, [f.name]: v }));
      }}
    />
  );

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <div className="presets" role="group" aria-label="Case">
        {KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            aria-pressed={kind === k.kind}
            onClick={() => {
              setKind(k.kind);
              setValues(toSetupValues(k.kind, {}));
              setPresetNote(null);
            }}
          >
            {k.label} ({k.level})
          </button>
        ))}
      </div>
      <fieldset>
        <legend>{KINDS.find((k) => k.kind === kind)?.label}</legend>
        {fields.map(field)}
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            load(p.request as Stored);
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

  // Built once per run, so a form edit does not redraw it.
  const scene = useMemo(() => result && collisionScene(result), [result]);

  return (
    <Workspace
      tryThis={TRY_THIS_BY_CASE.collisions[kind]}
      cases={KINDS}
      fields={fields}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run"}
        </button>
      }
      parameters={form}
      lesson={lesson}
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
      scene={scene}
      visualisation={result && <FoundationsCollisionsCharts result={result} />}
      results={result && <FoundationsCollisionsSummary result={result} />}
      assumptions={result && <FoundationsCollisionsAssumptions result={result} />}
      validation={result && <FoundationsCollisionsValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a case or a preset, then run. Momentum and kinetic-energy bars before and " +
          "after, the force-time graph and an animation (or, in 2-D, the momentum vectors) " +
          "appear here.",
        results:
          "The velocities after, the totals, the impulse and the average force, each marked " +
          "as IB syllabus, extension or modelling choice.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks that momentum is conserved, the impulses are equal and opposite, " +
          "and the energy bookkeeping adds up.",
      }}
    />
  );
}
