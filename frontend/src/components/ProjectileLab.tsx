"use client";

import { type FormEvent, type ReactNode, useState } from "react";

import {
  ApiError,
  type ProjectileResponse,
  type SolverSettings,
  simulateProjectile,
} from "@/lib/api/client";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  PARAMETER_FIELDS,
  SOLVER_FIELDS,
  SOLVER_METHODS,
  toProjectileParameters,
} from "@/lib/projectile/fields";
import { NumberField } from "./NumberField";
import { ProjectileScene } from "./animation/ProjectileScene";
import { ReferenceRunPanel } from "./ReferenceRunPanel";
import {
  ProjectileAssumptions,
  ProjectileCharts,
  ProjectileSummary,
  ProjectileValidation,
} from "./ProjectileResults";
import { ProjectilePlayground } from "./ProjectilePlayground";
import { STALE_INPUTS_NOTE, Workspace, runStatus } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";

type FormValues = Record<string, string>;

const ALL_FIELDS: readonly NumericFieldSpec[] = [...PARAMETER_FIELDS, ...SOLVER_FIELDS];
const INITIAL_VALUES: FormValues = Object.fromEntries(
  ALL_FIELDS.map((f) => [f.name, String(f.default)]),
);
// The page shows the simulation and, under its results, the launch-angle sweep.
const PAGE_MODELS = ["physics.projectile", "physics.projectile.angle_sweep"] as const;

export function ProjectileLab({ intro }: { intro?: ReactNode } = {}) {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [method, setMethod] = useState<SolverSettings["method"]>("DOP853");
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectileResponse | null>(null);
  // Everything the result depends on, as one string: the result is current only while the
  // form still matches the inputs it was computed from.
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([values, method]);
  const referenceRun = useReferenceRun();

  // A sweep's stored parameters have no launch angle (it does not use one): keep the current.
  const reopened = useReopenedRun(
    ["physics.projectile", "physics.projectile.angle_sweep"],
    (run) => {
      const inputs = run.inputs as {
        parameters: Record<string, number>;
        solver?: { method: SolverSettings["method"]; rtol: number; atol: number };
      };
      const stored: Record<string, number | undefined> = {
        ...inputs.parameters,
        rtol: inputs.solver?.rtol,
        atol: inputs.solver?.atol,
      };
      setValues((prev) =>
        Object.fromEntries(
          Object.entries(prev).map(([k, v]) => [
            k,
            stored[k] === undefined ? v : String(stored[k]),
          ]),
        ),
      );
      if (inputs.solver) setMethod(inputs.solver.method);
      if (run.model_id === "physics.projectile.angle_sweep")
        return "Run the simulation, then sweep the launch angle.";
    },
  );

  const errors = Object.fromEntries(
    ALL_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    await runWith(values);
  }

  /** Run the simulation for these values (the playground's settings run it as they change). */
  async function runWith(vals: FormValues) {
    const bad = ALL_FIELDS.some((f) => validateField(f, vals[f.name] ?? "") !== null);
    if (bad) return;
    const num = (name: string) => Number(vals[name]);
    const key = JSON.stringify([vals, method]);
    setStatus("running");
    setApiError(null);
    try {
      setResult(
        await simulateProjectile({
          parameters: toProjectileParameters(vals),
          solver: { method, rtol: num("rtol"), atol: num("atol") },
        }),
      );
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
    <form onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>Physical parameters</legend>
        {PARAMETER_FIELDS.map(field)}
      </fieldset>
      <fieldset>
        <legend>Numerical solver</legend>
        <div className="field">
          <label htmlFor="field-method">Method</label>
          <select
            id="field-method"
            value={method}
            onChange={(e) => setMethod(e.target.value as SolverSettings["method"])}
          >
            {SOLVER_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        {SOLVER_FIELDS.map(field)}
      </fieldset>
      <button type="submit" disabled={status === "running"}>
        {status === "running" ? "Running…" : "Run simulation"}
      </button>
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  const stale = result !== null && resultKey !== currentKey;
  const playground = (
    <ProjectilePlayground
      speed={Number(values.initial_speed)}
      angle={Number(values.launch_angle_deg)}
      drag={Number(values.drag_coefficient)}
      mass={Number(values.mass)}
      height={Number(values.launch_height)}
      gravity={Number(values.gravity)}
      intro={intro}
      check={
        result && !stale
          ? {
              position: result.comparison.max_position_error,
              energy: result.comparison.max_energy_balance_residual,
            }
          : null
      }
      onCommit={(name, v) => {
        const next = { ...values, [name]: String(v) };
        setValues(next);
        void runWith(next);
      }}
      onSet={(v) => {
        const next = {
          ...values,
          initial_speed: String(v.speed),
          launch_angle_deg: String(v.angle),
          drag_coefficient: String(v.drag),
          mass: String(v.mass),
        };
        setValues(next);
        void runWith(next);
      }}
    />
  );

  return (
    <>
      {playground}
      <h2 className="pg-labhead">The full lab</h2>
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
          result && (
            <>
              <ProjectileCharts result={result} reference={referenceRun.response} />
              <h3>Animation</h3>
              <ProjectileScene
                key={result.metadata.run_id}
                t={result.series.t}
                x={result.series.x_numerical}
                y={result.series.y_numerical}
                refT={result.series.t}
                refX={result.series.x_analytical}
                refY={result.series.y_analytical}
                referenceLabel="Exact position at the numerical grid's times"
              />
            </>
          )
        }
        results={result && <ProjectileSummary result={result} referenceRun={referenceRun} />}
        assumptions={result && <ProjectileAssumptions result={result} />}
        validation={result && <ProjectileValidation result={result} />}
        placeholders={{
          visualisation:
            "Set the parameters and run the simulation. The trajectory and energy budget appear " +
            "here.",
          results:
            "Flight time, range, maximum height and impact speed from the analytical solution.",
          assumptions: "The model's assumptions are listed with every run.",
          validation:
            "SimForge solves the motion twice, analytically and with an adaptive Runge–Kutta " +
            "solver, and reports here how far apart the two are.",
        }}
      />
    </>
  );
}
