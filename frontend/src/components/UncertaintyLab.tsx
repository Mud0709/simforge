"use client";

import { type FormEvent, useEffect, useState } from "react";

import {
  ApiError,
  type FoundationsUncertaintyPreset,
  type FoundationsUncertaintyResponse,
  listFoundationsUncertaintyPresets,
  simulateFoundationsUncertainty,
} from "@/lib/api/client";
import { UNCERTAINTY_LESSON } from "@/lib/lessons/ibOlder";
import { presetName } from "@/lib/presetName";
import { validateField } from "@/lib/fields";
import {
  type ErrorShape,
  OPERATIONS,
  type Operation,
  UNCERTAINTY_FIELDS,
  type UncertaintyForm,
  toUncertaintyForm,
  toUncertaintyRequest,
  visibleFields,
} from "@/lib/foundations/uncertainty/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import {
  UncertaintyAssumptions,
  UncertaintyChart,
  UncertaintySummary,
  UncertaintyValidation,
} from "./UncertaintyResults";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["physics.foundations.uncertainty"] as const;
type Stored = Parameters<typeof toUncertaintyForm>[0];

const SENTENCE_FIELDS = Object.values(UNCERTAINTY_FIELDS);

/** The form as one list of settings, which is how a lesson fills it in. */
const flat = ({ values, ...rest }: UncertaintyForm) => ({ ...values, ...rest });
const unflat = ({ operation, error_shape, ...values }: Record<string, string>) =>
  ({ operation, error_shape, values }) as unknown as UncertaintyForm;

/** IB Foundations P11, part 1: propagating uncertainties (Physics Tool 3). */
export function UncertaintyLab() {
  const [form, setForm] = useState<UncertaintyForm>(() => toUncertaintyForm({}));
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<FoundationsUncertaintyResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const [presets, setPresets] = useState<FoundationsUncertaintyPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const currentKey = JSON.stringify(form);
  useStartingRun("physics.foundations.uncertainty", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) =>
    setForm(toUncertaintyForm(run.inputs as Stored)),
  );

  useEffect(() => {
    let current = true;
    listFoundationsUncertaintyPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const shown = visibleFields(form.operation);
  const errors = Object.fromEntries(
    shown.map((name) => [name, validateField(UNCERTAINTY_FIELDS[name], form.values[name])]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: UNCERTAINTY_LESSON,
    defaults: flat(toUncertaintyForm({})),
    values: flat(form),
    fill: (v) => {
      setForm(unflat(v));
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
        await simulateFoundationsUncertainty({ ...toUncertaintyRequest(form), ...lesson.unsaved }),
      );
      setResultKey(key);
    } catch (err) {
      // The server refuses inputs outside the contract (such as a normal shape with ÷) and
      // says why.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const numberField = (name: keyof typeof UNCERTAINTY_FIELDS) => (
    <NumberField
      key={name}
      field={UNCERTAINTY_FIELDS[name]}
      asked={lesson.asked === name}
      value={form.values[name]}
      error={touched ? (errors[name] ?? null) : null}
      onChange={(v) => {
        setPresetNote(null);
        setForm((p) => ({ ...p, values: { ...p.values, [name]: v } }));
      }}
    />
  );

  const formView = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>The measurements</legend>
        <div className={lesson.asked === "operation" ? "field asked" : "field"}>
          <label htmlFor="uncertainty-operation">Operation</label>
          <select
            id="uncertainty-operation"
            value={form.operation}
            onChange={(e) => {
              setPresetNote(null);
              setForm((p) => ({ ...p, operation: e.target.value as Operation }));
            }}
          >
            {OPERATIONS.map((o) => (
              <option key={o.op} value={o.op}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        {shown.filter((n) => n !== "samples" && n !== "seed").map(numberField)}
      </fieldset>
      <fieldset>
        <legend>The random sample (beyond the IB syllabus)</legend>
        <div className="field">
          <label htmlFor="uncertainty-shape">Error shape</label>
          <select
            id="uncertainty-shape"
            value={form.error_shape}
            onChange={(e) => setForm((p) => ({ ...p, error_shape: e.target.value as ErrorShape }))}
          >
            <option value="uniform">Uniform: anywhere in ± Δ, equally likely</option>
            <option value="normal">Normal: Δ is one standard deviation</option>
          </select>
        </div>
        {numberField("samples")}
        {numberField("seed")}
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            setForm(toUncertaintyForm(p.request as Stored));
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
      tryThis={TRY_THIS.uncertainty}
      fields={SENTENCE_FIELDS}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run"}
        </button>
      }
      parameters={formView}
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
      visualisation={result && <UncertaintyChart result={result} />}
      results={result && <UncertaintySummary result={result} />}
      assumptions={result && <UncertaintyAssumptions result={result} />}
      validation={result && <UncertaintyValidation result={result} />}
      placeholders={{
        visualisation:
          "Run to see a random sample of results, with the IB range and the true worst case " +
          "marked on it.",
        results:
          "The IB rule step by step, then the true worst case and the typical spread beside it.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks the sample against the worst case and against the exact mean and " +
          "variance.",
      }}
    />
  );
}
