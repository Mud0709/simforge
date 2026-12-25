"use client";

import { type FormEvent, useMemo, useState } from "react";

import { SOLOW_LESSON } from "@/lib/lessons/labEconomy";
import { pick } from "@/lib/lessons/rows";
import { ApiError, type SolowRequest, type SolowResponse, simulateSolow } from "@/lib/api/client";
import {
  ALL_SOLOW_FIELDS,
  ECONOMY_FIELDS,
  POLICY_FIELDS,
  START_FIELDS,
  effectiveDepreciationProblem,
} from "@/lib/economy/solowFields";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { SolowScene } from "./animation/SolowScene";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { SolowAssumptions, SolowCharts, SolowSummary, SolowValidation } from "./SolowResults";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

type FormValues = Record<string, string>;

const INITIAL_VALUES: FormValues = Object.fromEntries(
  ALL_SOLOW_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["economy.solow"] as const;

function fieldErrors(values: FormValues): Record<string, string | null> {
  const errors = Object.fromEntries(
    ALL_SOLOW_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  // Cross-field rules mirrored from the server (which remains the authority).
  if (!errors.population_growth && !errors.technology_growth && !errors.depreciation) {
    errors.depreciation = effectiveDepreciationProblem(
      Number(values.population_growth),
      Number(values.technology_growth),
      Number(values.depreciation),
    );
  }
  if (!errors.policy_year && !errors.horizon_years) {
    if (Number(values.policy_year) >= Number(values.horizon_years)) {
      errors.policy_year = "Must be below the horizon";
    }
  }
  return errors;
}

export function SolowLab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<SolowResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify(values);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("economy.solow", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(["economy.solow"], (run) => {
    const inputs = run.inputs as {
      parameters: Record<string, number>;
      policy: Record<string, number>;
      horizon_years: number;
    };
    const stored: Record<string, number | undefined> = {
      ...inputs.parameters,
      ...inputs.policy,
      horizon_years: inputs.horizon_years,
    };
    setValues((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([k, v]) => [k, stored[k] === undefined ? v : String(stored[k])]),
      ),
    );
  });

  const errors = fieldErrors(values);
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: SOLOW_LESSON,
    defaults: INITIAL_VALUES,
    values: values,
    fill: (v) => {
      setValues((prev) => pick(v, prev));
    },
    result,
    stale,
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    const num = (name: string) => Number(values[name]);
    // Written out field by field so tsc checks every name against the generated contract.
    const body: SolowRequest = {
      parameters: {
        capital_share: num("capital_share"),
        savings_rate: num("savings_rate"),
        depreciation: num("depreciation"),
        population_growth: num("population_growth"),
        technology_growth: num("technology_growth"),
        initial_capital_ratio: num("initial_capital_ratio"),
      },
      policy: { new_savings_rate: num("new_savings_rate"), policy_year: num("policy_year") },
      horizon_years: num("horizon_years"),
      ...lesson.unsaved,
    };
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(await simulateSolow(body));
      setResultKey(key);
    } catch (err) {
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
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Solow model inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>Economy</legend>
        {ECONOMY_FIELDS.map(field)}
      </fieldset>
      <fieldset>
        <legend>Starting point</legend>
        {START_FIELDS.map(field)}
      </fieldset>
      <fieldset>
        <legend>Savings policy</legend>
        {POLICY_FIELDS.map(field)}
      </fieldset>
      <p className="note">Rates are fractions per year: 0.02 means 2% per year.</p>
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  // Built once per run, so a form edit does not redraw it.
  const scene = useMemo(
    () => result && <SolowScene key={result.metadata.run_id} result={result} />,
    [result],
  );

  return (
    <Workspace
      lesson={lesson}
      tryThis={TRY_THIS.solow}
      fields={ALL_SOLOW_FIELDS}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run model"}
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
      scene={scene}
      visualisation={
        result && (
          <SolowCharts result={result} reference={referenceRun.response} previous={previous} />
        )
      }
      results={result && <SolowSummary result={result} />}
      assumptions={result && <SolowAssumptions result={result} />}
      validation={result && <SolowValidation result={result} />}
      placeholders={{
        visualisation:
          "Run the model to see capital, consumption and output per worker over time, for " +
          "the baseline and for the savings-policy scenario.",
        results: "Steady states and convergence appear here.",
        assumptions: "The model's assumptions are listed with every run.",
        validation: "Each run reports its own numerical checks here.",
      }}
    />
  );
}
