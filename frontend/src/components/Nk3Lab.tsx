"use client";

import { type FormEvent, useState } from "react";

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
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { formatSig } from "@/lib/format";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { type ImpulseInputs, Nk3ImpulsePanel } from "./Nk3ImpulsePanel";
import { type MonteCarloInputs, Nk3MonteCarloPanel } from "./Nk3MonteCarloPanel";
import { Nk3SensitivityPanel, type SensitivityInputs } from "./Nk3SensitivityPanel";
import { Nk3SchoolsPanel, type SchoolsInputs } from "./Nk3SchoolsPanel";
import { NumberField } from "./NumberField";
import { Nk3Assumptions, Nk3Charts, Nk3Summary, Nk3Validation } from "./Nk3Results";
import { ReferenceRunPanel } from "./ReferenceRunPanel";
import { ShockListEditor, type ShockValues } from "./ShockListEditor";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";

type FormValues = Record<string, string>;

const INITIAL_VALUES: FormValues = Object.fromEntries(
  NK3_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["economy.nk3"] as const;
const IRF_MODEL = "economy.nk3.impulse_responses";
const SCHOOLS_MODEL = "economy.nk3.schools";
const MC_MODEL = "economy.nk3.monte_carlo";
const SENS_MODEL = "economy.nk3.sensitivity";

/** A form value as a number, or null while it is empty or not a number (nothing is shown then). */
const parsed = (raw: string | undefined) => (raw?.trim() ? Number(raw) : Number.NaN);

/** The stability condition kappa a phi_pi < 2(1 - a phi_x) from the form: a hint, the server decides. */
function StabilityHint({ values }: { values: FormValues }) {
  const [a, kappa, phiPi, phiX] = ["a", "kappa", "phi_pi", "phi_x"].map((n) => parsed(values[n]));
  if (![a, kappa, phiPi, phiX].every((v) => Number.isFinite(v))) return null;
  const lhs = kappa! * a! * phiPi!;
  const rhs = 2 * (1 - a! * phiX!);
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

/**
 * `withImpulses` adds the impulse-response panel (roadmap 3.4) under the workspace; the page
 * turns it on, and it is off by default so tests of the simulation alone see only its requests.
 */
export function Nk3Lab({ withImpulses = false }: { withImpulses?: boolean } = {}) {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [shocks, setShocks] = useState<ShockValues[]>([NK3_DEFAULT_SHOCK]);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<Nk3Response | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify({ values, shocks });
  const referenceRun = useReferenceRun();
  // A reopened impulse-response run's inputs; the key remounts the panel with them.
  const [impulse, setImpulse] = useState<{ key: number; inputs?: ImpulseInputs }>({ key: 0 });
  const [schools, setSchools] = useState<{ key: number; inputs?: SchoolsInputs }>({ key: 0 });
  const [monteCarlo, setMonteCarlo] = useState<{ key: number; inputs?: MonteCarloInputs }>({
    key: 0,
  });
  const [sensitivity, setSensitivity] = useState<{ key: number; inputs?: SensitivityInputs }>({
    key: 0,
  });

  const reopened = useReopenedRun(
    withImpulses ? [...PAGE_MODELS, IRF_MODEL, SCHOOLS_MODEL, MC_MODEL, SENS_MODEL] : PAGE_MODELS,
    (run) => {
      if (run.model_id === SENS_MODEL) {
        const sn = run.inputs as {
          parameters: Record<string, number>;
          outcome: string;
          preset: string;
          persistence: number | null;
          horizon: number;
          delta: number;
          sweep_parameter: string;
          lower: number;
          upper: number;
          n_points: number;
        };
        setValues((prev) =>
          Object.fromEntries(
            Object.entries(prev).map(([k, v]) => [
              k,
              sn.parameters[k] === undefined ? v : String(sn.parameters[k]),
            ]),
          ),
        );
        setSensitivity((prev) => ({
          key: prev.key + 1,
          inputs: {
            outcome: sn.outcome,
            preset: sn.preset,
            persistence: sn.persistence == null ? "" : String(sn.persistence),
            horizon: String(sn.horizon),
            delta: String(sn.delta),
            sweep_parameter: sn.sweep_parameter,
            lower: String(sn.lower),
            upper: String(sn.upper),
            n_points: String(sn.n_points),
          },
        }));
        return "It is a sensitivity run: its parameters are in the form, and its outcome, shock, tornado and sweep settings are in the Sensitivity panel.";
      }
      if (run.model_id === MC_MODEL) {
        const mc = run.inputs as {
          parameters: Record<string, number>;
          shocks: { kind: string; persistence: number; sigma: number }[];
          horizon: number;
          n_paths: number;
          seed: number;
        };
        setValues((prev) =>
          Object.fromEntries(
            Object.entries(prev).map(([k, v]) => [
              k,
              mc.parameters[k] === undefined ? v : String(mc.parameters[k]),
            ]),
          ),
        );
        setMonteCarlo((prev) => ({
          key: prev.key + 1,
          inputs: {
            shocks: mc.shocks.map((s) => ({
              kind: s.kind,
              persistence: String(s.persistence),
              sigma: String(s.sigma),
            })),
            horizon: String(mc.horizon),
            n_paths: String(mc.n_paths),
            seed: String(mc.seed),
          },
        }));
        return "It is a Monte Carlo run: its parameters are in the form, and its shocks, paths, horizon and seed are in the Monte Carlo panel.";
      }
      if (run.model_id === SCHOOLS_MODEL) {
        const sc = run.inputs as { preset: string; persistence: number | null; horizon: number };
        setSchools((prev) => ({
          key: prev.key + 1,
          inputs: {
            preset: sc.preset,
            persistence: sc.persistence == null ? "" : String(sc.persistence),
            horizon: String(sc.horizon),
          },
        }));
        return "It is a schools-of-thought run: its preset, persistence and horizon are in the Schools of thought panel.";
      }
      if (run.model_id === IRF_MODEL) {
        const irf = run.inputs as {
          parameters: Record<string, number>;
          preset: string;
          persistence: number | null;
          horizon: number;
        };
        setValues((prev) =>
          Object.fromEntries(
            Object.entries(prev).map(([k, v]) => [
              k,
              irf.parameters[k] === undefined ? v : String(irf.parameters[k]),
            ]),
          ),
        );
        setImpulse((prev) => ({
          key: prev.key + 1,
          inputs: {
            preset: irf.preset,
            persistence: irf.persistence == null ? "" : String(irf.persistence),
            horizon: String(irf.horizon),
          },
        }));
        return "It is an impulse-response run: its preset and horizon are in the Impulse responses panel.";
      }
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
          Object.entries(prev).map(([k, v]) => [
            k,
            stored[k] === undefined ? v : String(stored[k]),
          ]),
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
    },
  );

  const errors = Object.fromEntries(
    NK3_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors =
    Object.values(errors).some((e) => e !== null) ||
    shocks.some((s) =>
      NK3_SHOCK_FIELDS.some((f) => validateField(f, s[f.name as keyof ShockValues]) !== null),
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

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="NK model inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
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
        Illustrative model, not a real economy: sizes are in log points (demand, fiscal) or
        percentage points (monetary, cost-push). A shock is present from its start period; its
        persistence ρ is the share still present next period (1 = permanent, 0 = one-off).
      </p>
      <p className="note">
        Note that demand and fiscal shifts enter identically here (both move d_t); the label records
        the cause.
      </p>
      <p className="note">
        Note that cost-push is an inflation shock: s_t adds to this period&apos;s inflation, so
        prices rise while output falls. It must fade (persistence at most 0.9).
      </p>
      <StabilityHint values={values} />
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  const num = (name: string) => parsed(values[name]);
  const workspace = (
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
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} modelIds={PAGE_MODELS} />
        )
      }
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
        results:
          "The eigenvalues, the stability margin and the response to your shocks appear here.",
        assumptions: "The equations and assumptions are listed with every run.",
        validation: "Each run reports its own numerical checks here.",
      }}
    />
  );
  if (!withImpulses) return workspace;
  return (
    <>
      {workspace}
      <Nk3ImpulsePanel
        key={impulse.key}
        initial={impulse.inputs}
        parameters={{
          a: num("a"),
          kappa: num("kappa"),
          phi_pi: num("phi_pi"),
          phi_x: num("phi_x"),
          beta: num("beta"),
        }}
      />
      <Nk3SchoolsPanel key={`schools-${schools.key}`} initial={schools.inputs} />
      <Nk3MonteCarloPanel
        key={`mc-${monteCarlo.key}`}
        initial={monteCarlo.inputs}
        parameters={{
          a: num("a"),
          kappa: num("kappa"),
          phi_pi: num("phi_pi"),
          phi_x: num("phi_x"),
          beta: num("beta"),
        }}
      />
      <Nk3SensitivityPanel
        key={`sens-${sensitivity.key}`}
        initial={sensitivity.inputs}
        parameters={{
          a: num("a"),
          kappa: num("kappa"),
          phi_pi: num("phi_pi"),
          phi_x: num("phi_x"),
          beta: num("beta"),
        }}
      />
    </>
  );
}
