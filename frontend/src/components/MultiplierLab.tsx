"use client";

import { type FormEvent, useMemo, useState } from "react";

import { MULTIPLIER_LESSON } from "@/lib/lessons/labEconomy";
import { flatRows, pick, takeRows } from "@/lib/lessons/rows";
import {
  ApiError,
  type MultiplierRequest,
  type MultiplierShock,
  type MultiplierResponse,
  simulateMultiplier,
} from "@/lib/api/client";
import {
  ALL_MULTIPLIER_FIELDS,
  DEFAULT_SHOCK,
  ECONOMY_FIELDS,
  MAX_SHOCKS,
  SHOCK_FIELDS,
  SHOCK_KINDS,
  SPENDING_FIELDS,
} from "@/lib/economy/multiplierFields";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import {
  MultiplierAssumptions,
  MultiplierCharts,
  MultiplierSummary,
  MultiplierValidation,
} from "./MultiplierResults";
import { MultiplierScene } from "./animation/MultiplierScene";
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
  ALL_MULTIPLIER_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["economy.multiplier"] as const;

const shockErrors = (s: ShockValues) =>
  SHOCK_FIELDS.map((f) => validateField(f, s[f.name as keyof ShockValues]));

const SENTENCE_FIELDS = [...ALL_MULTIPLIER_FIELDS, ...SHOCK_FIELDS];

const flat = (f: { values: FormValues; shocks: ShockValues[] }) => ({
  ...f.values,
  ...flatRows("shock", f.shocks),
});

export function MultiplierLab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [shocks, setShocks] = useState<ShockValues[]>([DEFAULT_SHOCK]);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<MultiplierResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify({ values, shocks });
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("economy.multiplier", currentKey, setResult, setResultKey);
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
    ALL_MULTIPLIER_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors =
    Object.values(errors).some((e) => e !== null) ||
    shocks.some((s) => shockErrors(s).some((e) => e !== null));

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: MULTIPLIER_LESSON,
    defaults: flat({ values: INITIAL_VALUES, shocks: [DEFAULT_SHOCK] }),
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
    const body: MultiplierRequest = {
      parameters: {
        mpc: num("mpc"),
        tax_rate: num("tax_rate"),
        import_propensity: num("import_propensity"),
        autonomous_consumption: num("autonomous_consumption"),
        investment: num("investment"),
        government_spending: num("government_spending"),
        exports: num("exports"),
        lump_sum_tax: num("lump_sum_tax"),
      },
      shocks: shocks.map((s) => ({
        kind: s.kind as MultiplierShock["kind"],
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
      setResult(await simulateMultiplier(body));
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
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Multiplier model inputs">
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
        <legend>Starting spending, tax and horizon</legend>
        {SPENDING_FIELDS.map(field)}
      </fieldset>
      <ShockListEditor
        shocks={shocks}
        onChange={setShocks}
        kinds={SHOCK_KINDS}
        fields={SHOCK_FIELDS}
        defaultShock={DEFAULT_SHOCK}
        maxShocks={MAX_SHOCKS}
        showErrors={touched}
      />
      <p className="note">
        These are model units, not a real economy. A shock is present from its start period; its
        persistence ρ is the share still present next period (1 = permanent, 0 = one-off).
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
    () => result && <MultiplierScene key={result.metadata.run_id} result={result} />,
    [result],
  );

  return (
    <Workspace
      lesson={lesson}
      tryThis={TRY_THIS.multiplier}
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
          <MultiplierCharts result={result} reference={referenceRun.response} previous={previous} />
        )
      }
      results={result && <MultiplierSummary result={result} />}
      assumptions={result && <MultiplierAssumptions result={result} />}
      validation={result && <MultiplierValidation result={result} />}
      placeholders={{
        visualisation:
          "Run the model to see output, the rounds of spending and the budget balance.",
        results: "The multiplier and what your shocks did to output appear here.",
        assumptions: "The equations and assumptions are listed with every run.",
        validation: "Each run reports its own numerical checks here.",
      }}
    />
  );
}
