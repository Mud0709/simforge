"use client";

import { type FormEvent, useState } from "react";

import { OSCILLATOR_LESSON } from "@/lib/lessons/labPhysics";
import { pick } from "@/lib/lessons/rows";
import {
  ApiError,
  type OscillatorResponse,
  type SolverSettings,
  simulateOscillator,
} from "@/lib/api/client";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  OSCILLATOR_PARAMETER_FIELDS,
  PRESETS,
  pointsFor,
  toOscillatorParameters,
} from "@/lib/oscillator/fields";
import { SOLVER_FIELDS, SOLVER_METHODS } from "@/lib/projectile/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { OscillatorScene } from "./animation/OscillatorScene";
import {
  OscillatorAssumptions,
  OscillatorCharts,
  OscillatorSummary,
  OscillatorValidation,
} from "./OscillatorResults";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { MoreSettings, STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

type FormValues = Record<string, string>;

const ALL_FIELDS: readonly NumericFieldSpec[] = [...OSCILLATOR_PARAMETER_FIELDS, ...SOLVER_FIELDS];
const INITIAL_VALUES: FormValues = Object.fromEntries(
  ALL_FIELDS.map((f) => [f.name, String(f.default)]),
);
// A preset sets every physical field: the contract's defaults, then its own changes.
const PHYSICAL_DEFAULTS = Object.fromEntries(
  OSCILLATOR_PARAMETER_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["physics.oscillator"] as const;

export function OscillatorLab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [method, setMethod] = useState<SolverSettings["method"]>("DOP853");
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<OscillatorResponse | null>(null);
  const previous = usePreviousRun(result);
  // The result is current only while the form still matches the inputs it came from.
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([values, method]);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("physics.oscillator", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(PAGE_MODELS, (run) => {
    const inputs = run.inputs as {
      parameters: Record<string, number>;
      solver: { method: SolverSettings["method"]; rtol: number; atol: number };
    };
    const stored: Record<string, number | undefined> = {
      ...inputs.parameters,
      rtol: inputs.solver.rtol,
      atol: inputs.solver.atol,
    };
    setValues((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([k, v]) => [k, stored[k] === undefined ? v : String(stored[k])]),
      ),
    );
    setMethod(inputs.solver.method);
  });

  const errors = Object.fromEntries(
    ALL_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: OSCILLATOR_LESSON,
    defaults: { ...INITIAL_VALUES, method: "DOP853" },
    values: { ...values, method: String(method) },
    fill: (v) => {
      setValues((prev) => pick(v, prev));
      setMethod(v.method as SolverSettings["method"]);
    },
    result,
    stale,
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    const num = (name: string) => Number(values[name]);
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(
        await simulateOscillator({
          parameters: toOscillatorParameters(values),
          ...pointsFor(toOscillatorParameters(values)),
          solver: { method, rtol: num("rtol"), atol: num("atol") },
          ...lesson.unsaved,
        }),
      );
      setResultKey(key);
    } catch (err) {
      // The server checks the combined rules (drive frequency, tolerances) and says why it
      // refused; its message is shown as it is.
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
      onChange={(v) => setValues((prev) => ({ ...prev, [f.name]: v }))}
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
        <legend>Physical parameters</legend>
        {OSCILLATOR_PARAMETER_FIELDS.map(field)}
      </fieldset>
      <MoreSettings
        title="Solver settings"
        invalid={touched && SOLVER_FIELDS.some((f) => errors[f.name])}
      >
        <fieldset>
          <legend>Numerical solver</legend>
          <div className="field">
            <label htmlFor="field-method">Method</label>
            <select
              id="field-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as SolverSettings["method"])}
            >
              {SOLVER_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          {SOLVER_FIELDS.map(field)}
        </fieldset>
      </MoreSettings>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((name) => ({
          name,
          load: () => setValues((prev) => ({ ...prev, ...PHYSICAL_DEFAULTS, ...PRESETS[name] })),
        }))}
      />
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
      tryThis={TRY_THIS.oscillator}
      fields={ALL_FIELDS}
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
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={PAGE_MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={
        result && (
          <OscillatorScene
            key={result.metadata.run_id}
            t={result.series.t}
            x={result.series.x}
            xExact={result.series.x_exact}
            cycles={result.diagnostics.cycles}
            repeats={
              (result.parameters.drive_amplitude ?? 0) > 0 ||
              !["overdamped", "critically_damped"].includes(result.derived.regime)
            }
          />
        )
      }
      visualisation={
        result && (
          <OscillatorCharts result={result} reference={referenceRun.response} previous={previous} />
        )
      }
      results={result && <OscillatorSummary result={result} />}
      assumptions={result && <OscillatorAssumptions result={result} />}
      validation={result && <OscillatorValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a preset or set your own spring, then run it. The graphs of position and energy " +
          "appear here.",
        results: "Run it to see the natural frequency, the damping and where the mass ends up.",
        assumptions: "The model's assumptions are listed with every run.",
        validation: "Each run is checked against the exact solution and against its energy budget.",
      }}
    />
  );
}
