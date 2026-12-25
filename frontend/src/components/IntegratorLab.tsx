"use client";

import { type FormEvent, useState } from "react";

import { INTEGRATOR_LESSON } from "@/lib/lessons/labPhysics";
import { pick } from "@/lib/lessons/rows";
import {
  ApiError,
  type IntegratorMethod,
  type IntegratorStudyResponse,
  runIntegratorStudy,
} from "@/lib/api/client";
import { DEFAULT_DT_TEXT, parseSteps } from "@/lib/integrators/steps";
import { validateField } from "@/lib/fields";
import { PARAMETER_FIELDS, toProjectileParameters } from "@/lib/projectile/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import {
  IntegratorAssumptions,
  IntegratorCharts,
  IntegratorOrders,
  IntegratorValidation,
} from "./IntegratorResults";
import { useLesson } from "./Lesson";
import { Setting } from "./Setting";
import { NumberField } from "./NumberField";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

export const METHOD_LABELS: Record<IntegratorMethod, string> = {
  euler: "Forward Euler (order 1)",
  rk4: "Classical RK4 (order 4)",
  verlet: "Velocity Verlet, implicit drag (order 2)",
};
const METHODS = Object.keys(METHOD_LABELS) as IntegratorMethod[];
const PAGE_MODELS = ["physics.projectile.integrators"] as const;

// The study defaults to stronger drag (b = 1 kg/s) than the simulator, matching the
// backend's default: with weak drag the exponential part of the solution is too small for
// RK4's error to rise above round-off at most step sizes.
const INITIAL: Record<string, string> = {
  ...Object.fromEntries(PARAMETER_FIELDS.map((f) => [f.name, String(f.default)])),
  drag_coefficient: "1",
};

export function IntegratorLab() {
  const [values, setValues] = useState(INITIAL);
  const [stepsText, setStepsText] = useState(DEFAULT_DT_TEXT);
  const [methods, setMethods] = useState<IntegratorMethod[]>(METHODS);
  const [touched, setTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<IntegratorStudyResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([values, stepsText, [...methods].sort()]);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("physics.projectile.integrators", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(["physics.projectile.integrators"], (run) => {
    const inputs = run.inputs as {
      parameters: Record<string, number>;
      dt_values: number[];
      methods: IntegratorMethod[];
    };
    setValues((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([k, v]) => [
          k,
          inputs.parameters[k] === undefined ? v : String(inputs.parameters[k]),
        ]),
      ),
    );
    setStepsText(inputs.dt_values.join(", "));
    setMethods(inputs.methods);
  });

  const fieldErrors = Object.fromEntries(
    PARAMETER_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  if (fieldErrors.drag_coefficient === null && Number(values.drag_coefficient) === 0) {
    fieldErrors.drag_coefficient = "Must be > 0 for this study (vacuum has nothing to converge)";
  }
  const steps = parseSteps(stepsText);
  const methodsError = methods.length === 0 ? "Select at least one method" : null;
  const hasErrors =
    Object.values(fieldErrors).some((e) => e !== null) || !steps.ok || methodsError !== null;

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: INTEGRATOR_LESSON,
    defaults: { ...INITIAL, steps: DEFAULT_DT_TEXT, methods: METHODS.join() },
    values: {
      ...values,
      steps: stepsText,
      methods: METHODS.filter((m) => methods.includes(m)).join(),
    },
    fill: (v) => {
      setValues((prev) => pick(v, prev));
      setStepsText(v.steps ?? "");
      setMethods(METHODS);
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
      // Keep the canonical method order regardless of click order.
      const ordered = METHODS.filter((m) => methods.includes(m));
      setResult(
        await runIntegratorStudy({
          parameters: toProjectileParameters(values),
          dt_values: steps.values,
          methods: ordered,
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

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Study inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>Physical parameters</legend>
        {PARAMETER_FIELDS.map((f) => (
          <NumberField
            key={f.name}
            field={f}
            value={values[f.name] ?? ""}
            error={touched ? (fieldErrors[f.name] ?? null) : null}
            onChange={(v) => setValues((prev) => ({ ...prev, [f.name]: v }))}
          />
        ))}
      </fieldset>
      <fieldset>
        <legend>Integrators</legend>
        {METHODS.map((m) => (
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
          plain="How long each step is. Shorter steps take more work and are more accurate."
        >
          <label htmlFor="field-dt">
            Time steps <span className="unit">(s, comma-separated)</span>
          </label>
          <textarea
            id="field-dt"
            rows={3}
            value={stepsText}
            aria-invalid={touched && !steps.ok}
            aria-describedby={touched && !steps.ok ? "field-dt-error" : undefined}
            onChange={(e) => setStepsText(e.target.value)}
          />
          {touched && !steps.ok && (
            <p className="field-error" id="field-dt-error">
              {steps.error}
            </p>
          )}
        </Setting>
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
      lesson={lesson}
      tryThis={TRY_THIS.integrators}
      fields={PARAMETER_FIELDS}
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
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={PAGE_MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      visualisation={
        result && (
          <IntegratorCharts result={result} reference={referenceRun.response} previous={previous} />
        )
      }
      results={result && <IntegratorOrders result={result} />}
      assumptions={result && <IntegratorAssumptions result={result} />}
      validation={result && <IntegratorValidation result={result} />}
      placeholders={{
        visualisation:
          "Each selected method integrates the motion over the analytical flight time with " +
          "every time step you list. Errors are measured against the analytical solution.",
        results: "Fitted convergence orders appear here, next to the theoretical ones.",
        assumptions: "The study's assumptions are listed with every run.",
        validation:
          "The order is fitted only over step sizes that satisfy a pre-declared rule. Every " +
          "run, and why it was included or excluded, appears here.",
      }}
    />
  );
}
