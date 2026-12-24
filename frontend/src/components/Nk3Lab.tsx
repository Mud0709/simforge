"use client";

import { type FormEvent, useMemo, useState } from "react";

import {
  ApiError,
  type Nk3Request,
  type Nk3Response,
  type Nk3Shock,
  simulateNk3,
} from "@/lib/api/client";
import {
  NK3_DEFAULT_SHOCK,
  NK3_FIELDS,
  NK3_MAX_SHOCKS,
  NK3_SHOCK_FIELDS,
  NK3_SHOCK_KINDS,
} from "@/lib/economy/nk3Fields";
import { shockFields } from "@/lib/economy/costPush";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { formatSig } from "@/lib/format";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Nk3Scene } from "./animation/Nk3Scene";
import { NumberField } from "./NumberField";
import { Nk3Simple } from "./Nk3Simple";
import { Nk3Assumptions, Nk3Charts, Nk3Summary, Nk3Validation } from "./Nk3Results";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { ShockListEditor, type ShockValues } from "./ShockListEditor";
import { MoreSettings, STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

type FormValues = Record<string, string>;

const INITIAL_VALUES: FormValues = Object.fromEntries(
  NK3_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["economy.nk3"] as const;

/** A form value as a number, or null while it is empty or not a number (nothing is shown then). */
const parsed = (raw: string | undefined) => (raw?.trim() ? Number(raw) : Number.NaN);

/** Both sides of the stability condition kappa a phi_pi < 2(1 - a phi_x), from the form. */
function stability(values: FormValues): { lhs: number; rhs: number } | null {
  const [a, kappa, phiPi, phiX] = ["a", "kappa", "phi_pi", "phi_x"].map((n) => parsed(values[n]));
  if (![a, kappa, phiPi, phiX].every((v) => Number.isFinite(v))) return null;
  return { lhs: kappa! * a! * phiPi!, rhs: 2 * (1 - a! * phiX!) };
}

/** The stability condition with the form's numbers: a hint, the server decides. */
function StabilityHint({ sides }: { sides: ReturnType<typeof stability> }) {
  if (!sides) return null;
  const { lhs, rhs } = sides;
  return (
    <p className="note">
      Stability needs 0 &lt; κ·a·φ_π &lt; 2(1 − a·φ_x): here{" "}
      <span data-testid="stability-lhs">{formatSig(lhs)}</span> against{" "}
      <span data-testid="stability-rhs">{formatSig(rhs)}</span>, so the form is{" "}
      <strong data-testid="stability-hint">
        {lhs < rhs ? "inside the stable region" : "outside the stable region"}
      </strong>{" "}
      (a hint only: the server decides).
    </p>
  );
}

const SENTENCE_FIELDS = [...NK3_FIELDS, ...NK3_SHOCK_FIELDS];

export function Nk3Lab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [shocks, setShocks] = useState<ShockValues[]>([NK3_DEFAULT_SHOCK]);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<Nk3Response | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify({ values, shocks });
  useStartingRun("economy.nk3", currentKey, setResult, setResultKey);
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
    NK3_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors =
    Object.values(errors).some((e) => e !== null) ||
    shocks.some((s) =>
      shockFields(NK3_SHOCK_FIELDS, s.kind).some(
        (f) => validateField(f, s[f.name as keyof ShockValues]) !== null,
      ),
    );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    const num = (name: string) => Number(values[name]);
    // Written out field by field so tsc checks every name against the generated contract.
    const body: Nk3Request = {
      parameters: {
        a: num("a"),
        kappa: num("kappa"),
        phi_pi: num("phi_pi"),
        phi_x: num("phi_x"),
        beta: num("beta"),
      },
      shocks: shocks.map((s) => ({
        kind: s.kind as Nk3Shock["kind"],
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
      setResult(await simulateNk3(body));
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

  const sides = stability(values);
  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="NK model inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <Nk3Simple
        shocks={shocks}
        onShocks={setShocks}
        phiPi={values.phi_pi ?? ""}
        onPhiPi={(v) => setValues((prev) => ({ ...prev, phi_pi: v }))}
        settles={!sides || sides.lhs < sides.rhs}
      />
      <MoreSettings title="All settings" invalid={touched && hasErrors}>
        <fieldset>
          <legend>Economy, policy rule and horizon</legend>
          {NK3_FIELDS.map(field)}
        </fieldset>
        <ShockListEditor
          shocks={shocks}
          onChange={setShocks}
          kinds={NK3_SHOCK_KINDS}
          fields={NK3_SHOCK_FIELDS}
          defaultShock={NK3_DEFAULT_SHOCK}
          maxShocks={NK3_MAX_SHOCKS}
          showErrors={touched}
        />
        <p className="note">
          This is a model, not a real economy. Sizes are in log points (demand, fiscal) or
          percentage points (monetary, cost-push). A shock is present from its start period; its
          persistence ρ is the share still present next period (1 = permanent, 0 = one-off).
        </p>
        <p className="note">
          Demand and fiscal shifts enter identically here (both move d_t). The label records the
          cause.
        </p>
        <p className="note">
          Cost-push is an inflation shock: s_t adds to this period&apos;s inflation, so prices rise
          while output falls. It must fade (persistence at most 0.9).
        </p>
        <StabilityHint sides={sides} />
      </MoreSettings>
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  // Built once per run, so a form edit does not redraw it.
  const scene = useMemo(
    () => result && <Nk3Scene key={result.metadata.run_id} result={result} />,
    [result],
  );

  return (
    <Workspace
      tryThis={TRY_THIS.nk3}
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
      staleNote={result && resultKey !== currentKey ? STALE_INPUTS_NOTE : null}
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={PAGE_MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={scene}
      visualisation={
        result && (
          <Nk3Charts result={result} reference={referenceRun.response} previous={previous} />
        )
      }
      results={result && <Nk3Summary result={result} />}
      assumptions={result && <Nk3Assumptions result={result} />}
      validation={result && <Nk3Validation result={result} />}
      placeholders={{
        visualisation:
          "Run the model to see the four gaps (output, inflation, real rate, unemployment) and the stability triangle.",
        results: "How stable the economy is and what your shocks did appear here.",
        assumptions: "The equations and assumptions are listed with every run.",
        validation: "Each run reports its own numerical checks here.",
      }}
    />
  );
}
