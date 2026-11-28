"use client";

import { type FormEvent, useState } from "react";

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
  type ShockValues,
} from "@/lib/economy/multiplierFields";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  MultiplierAssumptions,
  MultiplierCharts,
  MultiplierSummary,
  MultiplierValidation,
} from "./MultiplierResults";
import { NumberField } from "./NumberField";
import { ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";

type FormValues = Record<string, string>;

const INITIAL_VALUES: FormValues = Object.fromEntries(
  ALL_MULTIPLIER_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["economy.multiplier"] as const;

const shockErrors = (s: ShockValues) =>
  SHOCK_FIELDS.map((f) => validateField(f, s[f.name as keyof ShockValues]));

export function MultiplierLab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [shocks, setShocks] = useState<ShockValues[]>([DEFAULT_SHOCK]);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<MultiplierResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify({ values, shocks });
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

  const setShock = (i: number, patch: Partial<ShockValues>) =>
    setShocks((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const shockEditor = (
    <fieldset>
      <legend>Shocks</legend>
      {shocks.map((s, i) => {
        const errs = shockErrors(s);
        return (
          <fieldset key={i}>
            <legend>{`Shock ${i + 1}`}</legend>
            <div className="field">
              <label htmlFor={`field-shock${i}-kind`}>Kind</label>
              <select
                id={`field-shock${i}-kind`}
                value={s.kind}
                onChange={(e) => setShock(i, { kind: e.target.value })}
              >
                {SHOCK_KINDS.map(([id, text]) => (
                  <option key={id} value={id}>
                    {text}
                  </option>
                ))}
              </select>
            </div>
            {SHOCK_FIELDS.map((f, k) => (
              <NumberField
                key={f.name}
                field={f}
                idPrefix={`shock${i}-`}
                value={s[f.name as keyof ShockValues]}
                error={touched ? (errs[k] ?? null) : null}
                onChange={(v) => setShock(i, { [f.name]: v })}
              />
            ))}
            <button
              type="button"
              className="secondary"
              onClick={() => setShocks((prev) => prev.filter((_, j) => j !== i))}
            >
              {`Remove shock ${i + 1}`}
            </button>
          </fieldset>
        );
      })}
      <button
        type="button"
        className="secondary"
        disabled={shocks.length >= MAX_SHOCKS}
        onClick={() => setShocks((prev) => [...prev, DEFAULT_SHOCK])}
      >
        Add shock
      </button>
      {shocks.length >= MAX_SHOCKS && <p className="note">At most {MAX_SHOCKS} shocks.</p>}
    </fieldset>
  );

  const form = (
    <form onSubmit={onSubmit} noValidate aria-label="Multiplier model inputs">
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
        <legend>Baseline spending, tax and horizon</legend>
        {SPENDING_FIELDS.map(field)}
      </fieldset>
      {shockEditor}
      <p className="note">
        Illustrative model units, not a real economy. A shock is present from its start period; its
        persistence ρ is the share still present next period (1 = permanent, 0 = one-off).
      </p>
      <button type="submit" disabled={status === "running"}>
        {status === "running" ? "Running…" : "Run model"}
      </button>
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  return (
    <Workspace
      parameters={form}
      status={runStatus(status, result)}
      staleNote={result && resultKey !== currentKey ? STALE_INPUTS_NOTE : null}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} modelIds={PAGE_MODELS} />
        )
      }
      visualisation={
        result && <MultiplierCharts result={result} reference={referenceRun.response} />
      }
      results={result && <MultiplierSummary result={result} />}
      assumptions={result && <MultiplierAssumptions result={result} />}
      validation={result && <MultiplierValidation result={result} />}
      placeholders={{
        visualisation:
          "Run the model to see output, the deviation from baseline, the rounds of spending " +
          "and the budget balance.",
        results: "The multiplier and the response to your shocks appear here.",
        assumptions: "The equations and assumptions are listed with every run.",
        validation: "Each run reports its own numerical checks here.",
      }}
    />
  );
}
