"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";

import {
  ApiError,
  type FoundationsGravityPreset,
  type FoundationsGravityResponse,
  listFoundationsGravityPresets,
  simulateFoundationsGravity,
} from "@/lib/api/client";
import { GRAVITY_LESSONS } from "@/lib/lessons/ibOlder";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  GRAVITY_FIELDS,
  GRAVITY_KINDS,
  type GravityKind,
  toGravityRequest,
  toGravityValues,
} from "@/lib/foundations/gravity/fields";
import { TRY_THIS_BY_CASE } from "@/lib/workspace/tryThis";
import {
  FoundationsGravityAssumptions,
  FoundationsGravityCharts,
  FoundationsGravitySummary,
  FoundationsGravityValidation,
  gravityScene,
} from "./FoundationsGravityResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["physics.foundations.gravity"] as const;

type Stored = { setup?: Record<string, unknown> & { kind?: GravityKind } };

/** IB Foundations P9: gravitational fields and circular orbits (IB Physics D.1). */
export function FoundationsGravityLab() {
  const [kind, setKind] = useState<GravityKind>("circular_orbit");
  const [values, setValues] = useState<Record<string, string>>(() =>
    toGravityValues("circular_orbit", {}),
  );
  const [presets, setPresets] = useState<FoundationsGravityPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<FoundationsGravityResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([kind, values]);
  useStartingRun("physics.foundations.gravity", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const load = (r: Stored) => {
    const k = r.setup?.kind ?? "circular_orbit";
    setKind(k);
    setValues(toGravityValues(k, r.setup ?? {}));
  };

  const reopened = useReopenedRun(MODELS, (run) => load(run.inputs as Stored));

  useEffect(() => {
    let current = true;
    listFoundationsGravityPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const fields = GRAVITY_FIELDS[kind];
  const errors = Object.fromEntries(
    fields.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: GRAVITY_LESSONS[kind],
    defaults: toGravityValues(kind, {}),
    values: values,
    fill: (v) => {
      setValues(v);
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
        await simulateFoundationsGravity({ ...toGravityRequest(kind, values), ...lesson.unsaved }),
      );
      setResultKey(key);
    } catch (err) {
      // The server refuses an orbit inside the body or overlapping bodies, and says why.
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
      value={values[f.name] ?? ""}
      error={touched ? (errors[f.name] ?? null) : null}
      onChange={(v) => {
        setPresetNote(null);
        setValues((prev) => ({ ...prev, [f.name]: v }));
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
        {GRAVITY_KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            aria-pressed={kind === k.kind}
            onClick={() => {
              setKind(k.kind);
              setValues(toGravityValues(k.kind, {}));
              setPresetNote(null);
            }}
          >
            {k.label}
          </button>
        ))}
      </div>
      <fieldset>
        <legend>{GRAVITY_KINDS.find((k) => k.kind === kind)?.label}</legend>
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
  const scene = useMemo(() => result && gravityScene(result), [result]);

  return (
    <Workspace
      tryThis={TRY_THIS_BY_CASE.gravity[kind]}
      cases={GRAVITY_KINDS}
      fields={GRAVITY_FIELDS[kind]}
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
      visualisation={result && <FoundationsGravityCharts result={result} />}
      results={result && <FoundationsGravitySummary result={result} />}
      assumptions={result && <FoundationsGravityAssumptions result={result} />}
      validation={result && <FoundationsGravityValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a case or a preset, then run. The field and potential against distance, " +
          "Kepler's third law as a straight line, and the orbit animated (or the field between " +
          "two bodies) appear here.",
        results:
          "Field strength, orbital speed, period and, for HL, the potential, the energies and " +
          "the escape speed, each marked SL or HL.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks Kepler's third law, the energy relations, g = −ΔV/Δr and the 4.3 " +
          "two-body engine against its closed form.",
      }}
    />
  );
}
