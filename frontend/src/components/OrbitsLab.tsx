"use client";

import { type FormEvent, useEffect, useState, useMemo } from "react";

import { ORBIT_LESSON } from "@/lib/lessons/labPhysics";
import {
  ApiError,
  type TwoBodyPreset,
  type TwoBodyResponse,
  listOrbitsPresets,
  simulateOrbitsTwoBody,
} from "@/lib/api/client";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { ORBITS_FIELDS, toOrbitsFormValues, toOrbitsRequest } from "@/lib/orbits/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { OrbitsAssumptions, OrbitsCharts, OrbitsSummary, OrbitsValidation } from "./OrbitsResults";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { orbitPath } from "@/lib/orbits/path";
import { OrbitScene } from "./animation/OrbitScene";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

const MODELS = ["physics.orbits.two_body"] as const;

/** Two-body orbits (roadmap 4.3). */
export function OrbitsLab() {
  const [values, setValues] = useState<Record<string, string>>(() => toOrbitsFormValues({}));
  const [presets, setPresets] = useState<TwoBodyPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<TwoBodyResponse | null>(null);
  const previous = usePreviousRun(result);
  const path = useMemo(() => result && orbitPath(result), [result]);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify(values);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("physics.orbits.two_body", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) => {
    setValues(toOrbitsFormValues(run.inputs as Parameters<typeof toOrbitsFormValues>[0]));
  });

  useEffect(() => {
    let current = true;
    listOrbitsPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const errors = Object.fromEntries(
    ORBITS_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: ORBIT_LESSON,
    defaults: toOrbitsFormValues({}),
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
      setResult(await simulateOrbitsTwoBody({ ...toOrbitsRequest(values), ...lesson.unsaved }));
      setResultKey(key);
    } catch (err) {
      // The server refuses an orbit that is not bound and says what to change.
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
      <fieldset>
        <legend>Masses and the relative state at t = 0 (body 2 seen from body 1)</legend>
        {ORBITS_FIELDS.map(field)}
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            setValues(toOrbitsFormValues(p.request));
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
      tryThis={TRY_THIS.orbits}
      fields={ORBITS_FIELDS}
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
          <OrbitScene
            key={result.metadata.run_id}
            t={result.samples.t}
            x1={result.samples.x1}
            y1={result.samples.y1}
            x2={result.samples.x2}
            y2={result.samples.y2}
            path={path}
            fewSamples={result.few_samples_per_period}
          />
        )
      }
      visualisation={result && <OrbitsCharts result={result} />}
      results={result && <OrbitsSummary result={result} />}
      assumptions={result && <OrbitsAssumptions result={result} />}
      validation={result && <OrbitsValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a preset or set the masses and the start, then run. The bodies move here, with " +
          "graphs of their distance, energy and paths.",
        results: "Run it to see the size and shape of the orbit, its period and the escape speed.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks that the energy, the angular momentum and the eccentricity vector " +
          "stay constant and that Kepler's equation is solved at every sample.",
      }}
    />
  );
}
