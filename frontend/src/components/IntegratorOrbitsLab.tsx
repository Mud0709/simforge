"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";

import { ORBIT_INTEGRATOR_LESSON } from "@/lib/lessons/labPhysics";
import { pick } from "@/lib/lessons/rows";
import {
  ApiError,
  type OrbitIntegratorMethod,
  type OrbitIntegratorPreset,
  type OrbitIntegratorResponse,
  listOrbitIntegratorPresets,
  simulateOrbitIntegrators,
} from "@/lib/api/client";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  DEFAULT_STEPS_TEXT,
  INTEGRATOR_FIELDS,
  METHOD_ORDER,
  parseStepsPerOrbit,
  toIntegratorFormValues,
  toIntegratorRequest,
} from "@/lib/orbits/integratorFields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import {
  IntegratorOrbitsAssumptions,
  IntegratorOrbitsCharts,
  IntegratorOrbitsSummary,
  IntegratorOrbitsValidation,
  METHOD_LABELS,
} from "./IntegratorOrbitsResults";
import { OrbitRaceScene } from "./animation/OrbitRaceScene";
import { useLesson } from "./Lesson";
import { Setting } from "./Setting";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

const MODELS = ["physics.orbits.integrators"] as const;

/** Long-run integrator comparison on the Kepler problem (roadmap 4.4). */
export function IntegratorOrbitsLab() {
  const [values, setValues] = useState<Record<string, string>>(() => toIntegratorFormValues({}));
  const [stepsText, setStepsText] = useState(DEFAULT_STEPS_TEXT);
  const [methods, setMethods] = useState<OrbitIntegratorMethod[]>([...METHOD_ORDER]);
  const [presets, setPresets] = useState<OrbitIntegratorPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<OrbitIntegratorResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([values, stepsText, [...methods].sort()]);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("physics.orbits.integrators", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) => {
    const inputs = run.inputs as Parameters<typeof toIntegratorFormValues>[0];
    setValues(toIntegratorFormValues(inputs));
    if (inputs.steps_per_orbit) setStepsText(inputs.steps_per_orbit.join(", "));
    if (inputs.methods) setMethods(inputs.methods);
  });

  useEffect(() => {
    let current = true;
    listOrbitIntegratorPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const errors = Object.fromEntries(
    INTEGRATOR_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const steps = parseStepsPerOrbit(stepsText);
  const methodsError = methods.length === 0 ? "Select at least one method" : null;
  const hasErrors =
    Object.values(errors).some((e) => e !== null) || !steps.ok || methodsError !== null;

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: ORBIT_INTEGRATOR_LESSON,
    defaults: {
      ...toIntegratorFormValues({}),
      steps: DEFAULT_STEPS_TEXT,
      methods: METHOD_ORDER.join(),
    },
    values: {
      ...values,
      steps: stepsText,
      methods: METHOD_ORDER.filter((m) => methods.includes(m)).join(),
    },
    fill: (v) => {
      setValues((prev) => pick(v, prev));
      setStepsText(v.steps ?? "");
      setMethods([...METHOD_ORDER]);
      setPresetNote(null);
    },
    result,
    stale,
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors || !steps.ok) return;
    const key = currentKey;
    setRunning(true);
    setApiError(null);
    try {
      setResult(
        await simulateOrbitIntegrators({
          ...toIntegratorRequest(values, steps.values, methods),
          ...lesson.unsaved,
        }),
      );
      setResultKey(key);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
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
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Study inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>The orbit (body 2 seen from body 1 at t = 0) and its length</legend>
        {INTEGRATOR_FIELDS.map(field)}
      </fieldset>
      <fieldset>
        <legend>Integrators and step sizes</legend>
        {METHOD_ORDER.map((m) => (
          <label key={m} className="checkbox">
            <input
              type="checkbox"
              checked={methods.includes(m)}
              onChange={(e) =>
                setMethods((prev) =>
                  e.target.checked ? [...prev, m] : prev.filter((x) => x !== m),
                )
              }
            />
            {METHOD_LABELS[m]}
          </label>
        ))}
        {touched && methodsError && <p className="field-error">{methodsError}</p>}
        <Setting
          name="steps"
          plain="How many steps the computer takes for one trip round. More steps are more accurate."
        >
          <label htmlFor="field-steps">
            Steps per orbit{" "}
            <span className="unit">(whole numbers 8-20000, up to 4, comma-separated)</span>
          </label>
          <textarea
            id="field-steps"
            rows={2}
            value={stepsText}
            aria-invalid={touched && !steps.ok}
            aria-describedby={touched && !steps.ok ? "field-steps-error" : undefined}
            onChange={(e) => setStepsText(e.target.value)}
          />
          {touched && !steps.ok && (
            <p className="field-error" id="field-steps-error">
              {steps.error}
            </p>
          )}
        </Setting>
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            setValues(toIntegratorFormValues(p.request));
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
  const scene = useMemo(
    () => result && <OrbitRaceScene key={result.metadata.run_id} result={result} />,
    [result],
  );

  return (
    <Workspace
      lesson={lesson}
      tryThis={TRY_THIS.orbitIntegrators}
      fields={INTEGRATOR_FIELDS}
      runButton={
        <button type="submit" form="lab-form" disabled={running}>
          {running ? "Running…" : "Run study"}
        </button>
      }
      parameters={form}
      result={result}
      previous={previous}
      status={runStatus(running ? "running" : "idle", result)}
      staleNote={stale ? STALE_INPUTS_NOTE : null}
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={scene}
      visualisation={result && <IntegratorOrbitsCharts result={result} />}
      results={result && <IntegratorOrbitsSummary result={result} />}
      assumptions={result && <IntegratorOrbitsAssumptions result={result} />}
      validation={result && <IntegratorOrbitsValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a preset, choose the methods and how many steps per orbit, then run. The energy, " +
          "angular-momentum and phase errors against orbit number, and the last orbit against " +
          "the exact ellipse, appear here.",
        results: "Fitted growth of each method's error, and any run that stopped early.",
        assumptions: "The study's assumptions are listed with every run.",
        validation:
          "Each run checks the exact reference, the rounding of L and Euler's first step.",
      }}
    />
  );
}
