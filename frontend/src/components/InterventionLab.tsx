"use client";

import { type FormEvent, useState } from "react";

import { ApiError, type InterventionResponse, simulateIntervention } from "@/lib/api/client";
import { INTERVENTION_LESSON } from "@/lib/lessons/ibOlder";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  INTERVENTION_AMOUNT_FIELDS,
  INTERVENTION_CURVE_FIELDS,
  INTERVENTION_KINDS,
  type InterventionForm,
  type InterventionKind,
  type Side,
  curveFields,
  interventionFields,
  toInterventionForm,
  toInterventionRequest,
} from "@/lib/foundations/interventionFields";
import { TRY_THIS_BY_CASE } from "@/lib/workspace/tryThis";
import {
  InterventionAssumptions,
  InterventionCharts,
  InterventionSummary,
  InterventionValidation,
} from "./InterventionResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

const MODELS = ["economy.foundations.intervention"] as const;

const SENTENCE_FIELDS = [
  ...INTERVENTION_CURVE_FIELDS,
  ...Object.values(INTERVENTION_AMOUNT_FIELDS),
];

/** The form as one list of settings, which is how a lesson fills it in. */
const flat = ({ values, ...rest }: InterventionForm) => ({ ...values, ...rest });
const unflat = ({ kind, side, ...values }: Record<string, string>) =>
  ({ kind, side, values }) as InterventionForm;

/** IB Foundations A3: taxes, subsidies and price controls (Econ 2.7). */
export function InterventionLab() {
  const [form, setForm] = useState<InterventionForm>(() => toInterventionForm({}));
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<InterventionResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const request = toInterventionRequest(form);
  const currentKey = JSON.stringify(request);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("economy.foundations.intervention", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) => {
    setForm(toInterventionForm(run.inputs as Parameters<typeof toInterventionForm>[0]));
  });

  const fields = interventionFields(form.kind);
  const errors = Object.fromEntries(
    fields.map((f) => [f.name, validateField(f, form.values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: INTERVENTION_LESSON,
    defaults: flat(toInterventionForm({})),
    values: flat(form),
    fill: (v) => {
      setForm(unflat(v));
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
      setResult(await simulateIntervention({ ...request, ...lesson.unsaved }));
      setResultKey(key);
    } catch (err) {
      // The server refuses a policy outside its domain (such as a tax that ends trade) and
      // says what to change.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={f.name}
      field={f}
      value={form.values[f.name] ?? ""}
      error={touched ? (errors[f.name] ?? null) : null}
      onChange={(v) => setForm((p) => ({ ...p, values: { ...p.values, [f.name]: v } }))}
    />
  );

  const perUnit = form.kind === "tax" || form.kind === "subsidy";

  const formEl = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>
          {form.kind === "minimum_wage"
            ? "The job market: P is the wage, and the units are workers"
            : "The market: Qd = a − bP and Qs = c + dP"}
        </legend>
        {curveFields(form.kind).map(field)}
      </fieldset>
      <fieldset>
        <legend>The policy</legend>
        <div className="field">
          <label htmlFor="intervention-kind">Policy</label>
          <select
            id="intervention-kind"
            value={form.kind}
            onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value as InterventionKind }))}
          >
            {INTERVENTION_KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        {field(INTERVENTION_AMOUNT_FIELDS[form.kind])}
        {perUnit && (
          <div className="field">
            <label htmlFor="intervention-side">Paid to or by</label>
            <select
              id="intervention-side"
              value={form.side}
              onChange={(e) => setForm((p) => ({ ...p, side: e.target.value as Side }))}
            >
              <option value="sellers">Sellers</option>
              <option value="buyers">Buyers</option>
            </select>
          </div>
        )}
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
      tryThis={TRY_THIS_BY_CASE.intervention[form.kind]}
      cases={INTERVENTION_KINDS}
      fields={SENTENCE_FIELDS}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run"}
        </button>
      }
      parameters={formEl}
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
      visualisation={result && <InterventionCharts result={result} />}
      results={result && <InterventionSummary result={result} />}
      assumptions={result && <InterventionAssumptions result={result} />}
      validation={result && <InterventionValidation result={result} />}
      placeholders={{
        visualisation:
          "Choose a policy and run. The demand and supply diagram with the policy appears here.",
        results:
          "Prices, quantities, consumer and producer surplus, the government's revenue or " +
          "spending and the deadweight loss, before and after, and who bears a tax.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks the deadweight loss two ways, that taxing the other side gives the " +
          "same outcome, that buyers' share of a tax is d/(b + d), and the shortage or surplus.",
      }}
    />
  );
}
