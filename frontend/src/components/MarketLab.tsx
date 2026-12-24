"use client";

import { type FormEvent, useState } from "react";

import { ApiError, type MarketResponse, simulateMarket } from "@/lib/api/client";
import { MARKET_LESSON } from "@/lib/lessons/ibOlder";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  MARKET_CURVE_FIELDS,
  MARKET_ELASTICITY_FIELDS,
  MARKET_FIELDS,
  MARKET_SHIFT_FIELDS,
  toMarketFormValues,
  toMarketRequest,
} from "@/lib/foundations/marketFields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { MarketAssumptions, MarketCharts, MarketSummary, MarketValidation } from "./MarketResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["economy.foundations.market"] as const;

/** IB Foundations A1: market equilibrium and elasticity (Econ 2.1-2.3, 2.5-2.6). */
export function MarketLab() {
  const [values, setValues] = useState<Record<string, string>>(() => toMarketFormValues({}));
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<MarketResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify(values);
  useStartingRun("economy.foundations.market", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) => {
    setValues(toMarketFormValues(run.inputs as Parameters<typeof toMarketFormValues>[0]));
  });

  const errors = Object.fromEntries(
    MARKET_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: MARKET_LESSON,
    defaults: toMarketFormValues({}),
    values: values,
    fill: (v) => {
      setValues(v);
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
      setResult(await simulateMarket({ ...toMarketRequest(values), ...lesson.unsaved }));
      setResultKey(key);
    } catch (err) {
      // The server refuses a market with no positive equilibrium and says what to change.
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
        <legend>The market: Qd = a − bP and Qs = c + dP</legend>
        {MARKET_CURVE_FIELDS.map(field)}
      </fieldset>
      <fieldset>
        <legend>Shifts and the price you examine</legend>
        {MARKET_SHIFT_FIELDS.map(field)}
      </fieldset>
      <fieldset>
        <legend>Elasticities</legend>
        {MARKET_ELASTICITY_FIELDS.map(field)}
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
      tryThis={TRY_THIS.market}
      fields={MARKET_FIELDS}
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
      visualisation={result && <MarketCharts result={result} />}
      results={result && <MarketSummary result={result} />}
      assumptions={result && <MarketAssumptions result={result} />}
      validation={result && <MarketValidation result={result} />}
      placeholders={{
        visualisation:
          "Set the two curves and any shift, then run. The demand and supply diagram (before " +
          "and after) and the total-revenue curve appear here.",
        results:
          "The equilibrium before and after, the shortage or surplus at your price, consumer " +
          "and producer surplus, and PED, YED and PES, each labelled by how it was obtained.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks that the market clears at P*, that the IB elasticity formula agrees " +
          "with the slope form, and that total revenue moves as PED says.",
      }}
    />
  );
}
