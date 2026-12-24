"use client";

import { type FormEvent, useEffect, useState } from "react";

import {
  ApiError,
  type InequalityPreset,
  type InequalityResponse,
  listInequalityPresets,
  simulateInequality,
} from "@/lib/api/client";
import { INEQUALITY_LESSON } from "@/lib/lessons/ibOlder";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  BAND_FIELDS,
  INEQUALITY_FIELDS,
  TAX_SYSTEMS,
  MAX_GROUPS,
  parseShares,
  toInequalityFormValues,
  toInequalityRequest,
} from "@/lib/foundations/inequalityFields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import {
  InequalityAssumptions,
  InequalityCharts,
  InequalitySummary,
  InequalityValidation,
} from "./InequalityResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["economy.foundations.inequality"] as const;

const SENTENCE_FIELDS = [...INEQUALITY_FIELDS, ...BAND_FIELDS];

/** IB Foundations E8: the Lorenz curve and Gini coefficient (Econ 3.4). */
export function InequalityLab() {
  const [values, setValues] = useState<Record<string, string>>(() => toInequalityFormValues({}));
  const [presets, setPresets] = useState<InequalityPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<InequalityResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify(values);
  useStartingRun("economy.foundations.inequality", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) => {
    setPresetNote(null);
    setValues(toInequalityFormValues(run.inputs as Parameters<typeof toInequalityFormValues>[0]));
  });

  useEffect(() => {
    let current = true;
    listInequalityPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const banded = values.tax_system === "bands";
  const errors: Record<string, string | null> = Object.fromEntries(
    [...INEQUALITY_FIELDS, ...(banded ? BAND_FIELDS : [])].map((f) => [
      f.name,
      validateField(f, values[f.name] ?? ""),
    ]),
  );
  const parsed = parseShares(values.income_shares ?? "");
  errors.income_shares = parsed.error;
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const edit = (name: string, v: string) => {
    setPresetNote(null);
    setValues((prev) => ({ ...prev, [name]: v }));
  };

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: INEQUALITY_LESSON,
    defaults: toInequalityFormValues({}),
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
      setResult(await simulateInequality({ ...toInequalityRequest(values), ...lesson.unsaved }));
      setResultKey(key);
    } catch (err) {
      // The server checks each income's size and says what to change.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={f.name}
      field={f}
      asked={lesson.asked === f.name}
      value={values[f.name] ?? ""}
      error={touched ? (errors[f.name] ?? null) : null}
      onChange={(v) => edit(f.name, v)}
    />
  );

  const sharesError = touched ? errors.income_shares : null;
  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>Income of each equal-sized group</legend>
        <div className={lesson.asked === "income_shares" ? "field asked" : "field"}>
          <label htmlFor="inequality-shares">Group incomes, poorest first</label>
          <textarea
            id="inequality-shares"
            rows={2}
            value={values.income_shares ?? ""}
            aria-invalid={sharesError ? true : undefined}
            aria-describedby="inequality-shares-help"
            onChange={(e) => edit("income_shares", e.target.value)}
          />
        </div>
        <p id="inequality-shares-help" className="note">
          2 to {MAX_GROUPS} numbers separated by commas or spaces (use a point for decimals): 5 for
          quintiles, 10 for deciles. Percentages or any other scale; only each group&apos;s share of
          the total matters. {parsed.values.length} groups read.
        </p>
        {sharesError && (
          <p className="field-error" role="alert">
            {sharesError}
          </p>
        )}
      </fieldset>
      <fieldset>
        <legend>Tax and transfer</legend>
        <div className="field">
          <label htmlFor="tax-system">Income tax</label>
          <select
            id="tax-system"
            value={values.tax_system}
            onChange={(e) => edit("tax_system", e.target.value)}
          >
            {TAX_SYSTEMS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        {banded && field(BAND_FIELDS[0])}
        {field(INEQUALITY_FIELDS[0])}
        {banded && BAND_FIELDS.slice(1).map(field)}
        {field(INEQUALITY_FIELDS[1])}
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            setValues(toInequalityFormValues(p.request));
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
      tryThis={TRY_THIS.inequality}
      fields={SENTENCE_FIELDS}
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
      visualisation={result && <InequalityCharts result={result} />}
      results={result && <InequalitySummary result={result} />}
      assumptions={result && <InequalityAssumptions result={result} />}
      validation={result && <InequalityValidation result={result} />}
      placeholders={{
        visualisation:
          "Enter each group's income and a tax, then run. The Lorenz curve before and after " +
          "taxes and transfers appears here, against the line of perfect equality.",
        results: "The Gini coefficient before and after, and each group's share and tax rates.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks the Gini two independent ways, checks the after-policy Gini against " +
          "a closed form, and checks that income adds up.",
      }}
    />
  );
}
