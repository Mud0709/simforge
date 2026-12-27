"use client";

import { type FormEvent, useMemo, useState } from "react";

import { AD_AS_LESSON } from "@/lib/lessons/labEconomy";
import { flatRows, pick, takeRows } from "@/lib/lessons/rows";
import {
  type AdAsRequest,
  type AdAsResponse,
  type AdAsShock,
  ApiError,
  simulateAdAs,
} from "@/lib/api/client";
import {
  AD_AS_DEFAULT_SHOCK,
  AD_AS_FIELDS,
  AD_AS_MAX_SHOCKS,
  AD_AS_SHOCK_FIELDS,
  AD_AS_SHOCK_KINDS,
} from "@/lib/economy/adAsFields";
import { shockFields } from "@/lib/economy/costPush";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { AdAsAssumptions, AdAsCharts, AdAsSummary, AdAsValidation } from "./AdAsResults";
import { Maths } from "./Maths";
import { AdAsScene } from "./animation/AdAsScene";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { ShockListEditor, type ShockValues } from "./ShockListEditor";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

type FormValues = Record<string, string>;

const INITIAL_VALUES: FormValues = Object.fromEntries(
  AD_AS_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["economy.ad_as"] as const;

const SENTENCE_FIELDS = [...AD_AS_FIELDS, ...AD_AS_SHOCK_FIELDS];

const flat = (f: { values: FormValues; shocks: ShockValues[] }) => ({
  ...f.values,
  ...flatRows("shock", f.shocks),
});

export function AdAsLab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [shocks, setShocks] = useState<ShockValues[]>([AD_AS_DEFAULT_SHOCK]);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<AdAsResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify({ values, shocks });
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("economy.ad_as", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(PAGE_MODELS, (run) => {
    const inputs = run.inputs as {
      parameters: Record<string, number>;
      shocks: { kind: string; profile: Record<string, number> }[];
      horizon: number;
    };
    const stored: Record<string, number | undefined> = {
      ...inputs.parameters,
      horizon: inputs.horizon,
    };
    setValues((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([k, v]) => [k, stored[k] === undefined ? v : String(stored[k])]),
      ),
    );
    setShocks(
      inputs.shocks.map((s) => ({
        kind: s.kind,
        size: String(s.profile.size),
        start_period: String(s.profile.start_period),
        persistence: String(s.profile.persistence),
      })),
    );
  });

  const errors = Object.fromEntries(
    AD_AS_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors =
    Object.values(errors).some((e) => e !== null) ||
    shocks.some((s) =>
      shockFields(AD_AS_SHOCK_FIELDS, s.kind).some(
        (f) => validateField(f, s[f.name as keyof ShockValues]) !== null,
      ),
    );

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: AD_AS_LESSON,
    defaults: flat({ values: INITIAL_VALUES, shocks: [AD_AS_DEFAULT_SHOCK] }),
    values: flat({ values, shocks }),
    fill: (v) => {
      const [rows, rest] = takeRows<ShockValues>("shock", v);
      setShocks(rows);
      setValues((prev) => pick(rest, prev));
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
    const body: AdAsRequest = {
      parameters: { eta: num("eta"), kappa: num("kappa") },
      shocks: shocks.map((s) => ({
        kind: s.kind as AdAsShock["kind"],
        profile: {
          size: Number(s.size),
          start_period: Number(s.start_period),
          persistence: Number(s.persistence),
        },
      })),
      horizon: num("horizon"),
      ...lesson.unsaved,
    };
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(await simulateAdAs(body));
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
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="AD-AS model inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>Economy and horizon</legend>
        {AD_AS_FIELDS.map(field)}
      </fieldset>
      <ShockListEditor
        shocks={shocks}
        onChange={setShocks}
        kinds={AD_AS_SHOCK_KINDS}
        fields={AD_AS_SHOCK_FIELDS}
        defaultShock={AD_AS_DEFAULT_SHOCK}
        maxShocks={AD_AS_MAX_SHOCKS}
        showErrors={touched}
      />
      <p className="note">
        These are model units, not a real economy. A shock is present from its start period; its
        persistence ρ is the share still present next period (1 = permanent, 0 = one-off). Sizes are
        log points (about percent for small changes; 100 log points is about +172%).
      </p>
      <p className="note">
        Demand and fiscal shifts enter identically here (both move <Maths text={"d_t"} />
        ). The label records the cause.
      </p>
      <p className="note">
        Cost-push is an inflation shock: <Maths text={"s_t"} /> adds to this period&apos;s
        inflation, so prices rise while output falls. It must fade (persistence at most 0.9).
      </p>
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  // Built once per run, so a form edit does not redraw it.
  const scene = useMemo(
    () => result && <AdAsScene key={result.metadata.run_id} result={result} />,
    [result],
  );

  return (
    <Workspace
      lesson={lesson}
      tryThis={TRY_THIS.adAs}
      fields={SENTENCE_FIELDS}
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
          <AdAsCharts result={result} reference={referenceRun.response} previous={previous} />
        )
      }
      results={result && <AdAsSummary result={result} />}
      assumptions={result && <AdAsAssumptions result={result} />}
      validation={result && <AdAsValidation result={result} />}
      placeholders={{
        visualisation:
          "Run the model to see the output gap, the price level, inflation and the AD-AS diagram.",
        results: "How fast the economy adjusts and what your shocks did appear here.",
        assumptions: "The equations and assumptions are listed with every run.",
        validation: "Each run reports its own numerical checks here.",
      }}
    />
  );
}
