"use client";

import { type FormEvent, useState } from "react";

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
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { LaunchStage, launchOf } from "./animation/LaunchStage";
import { RunBar } from "./playback";
import { NumberField } from "./NumberField";
import { ProjectileScene } from "./animation/ProjectileScene";
import { ReferenceRunPanel } from "./ReferenceRunPanel";
import {
  ProjectileAssumptions,
  ProjectileCharts,
  ProjectileSummary,
  ProjectileValidation,
} from "./ProjectileResults";
import { MoreSettings, STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";

type FormValues = Record<string, string>;

const ALL_FIELDS: readonly NumericFieldSpec[] = [...PARAMETER_FIELDS, ...SOLVER_FIELDS];
const INITIAL_VALUES: FormValues = Object.fromEntries(
  ALL_FIELDS.map((f) => [f.name, String(f.default)]),
);
// The page shows the simulation and, under its results, the launch-angle sweep.
const PAGE_MODELS = ["physics.projectile", "physics.projectile.angle_sweep"] as const;

/** A finished run as the dotted path the next launch is compared with. */
const flightOf = (r: ProjectileResponse) => ({
  x: r.series.x_numerical,
  y: r.series.y_numerical,
  range: r.analytical.range,
});

export function ProjectileLab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [method, setMethod] = useState<SolverSettings["method"]>("DOP853");
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectileResponse | null>(null);
  const previous = usePreviousRun(result);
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
    const num = (name: string) => Number(values[name]);
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(
        await simulateProjectile({
          parameters: toProjectileParameters(values),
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
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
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
      <MoreSettings
        title="Solver settings"
        invalid={touched && SOLVER_FIELDS.some((f) => errors[f.name])}
      >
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
      </MoreSettings>
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  const stale = result !== null && resultKey !== currentKey;
  const shown = result && flightOf(result);
  const aim = launchOf(toProjectileParameters(values));
  const onAim = ({ speed, angle }: { speed: number; angle: number }) =>
    setValues((prev) => ({
      ...prev,
      initial_speed: String(speed),
      launch_angle_deg: String(angle),
    }));

  return (
    <Workspace
      tryThis={TRY_THIS.projectile}
      fields={ALL_FIELDS}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Launch"}
        </button>
      }
      parameters={form}
      result={result}
      previous={previous}
      status={runStatus(status, result)}
      staleNote={stale ? STALE_INPUTS_NOTE : null}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} modelIds={PAGE_MODELS} />
        )
      }
      scene={
        !result || stale ? (
          <>
            <LaunchStage
              label="The launcher, aimed with the current settings"
              title="The launcher; drag the arrow or use the settings to aim it"
              launch={aim}
              before={shown}
              onAim={onAim}
            />
            <RunBar />
          </>
        ) : (
          <ProjectileScene
            key={result.metadata.run_id}
            t={result.series.t}
            x={result.series.x_numerical}
            y={result.series.y_numerical}
            refT={result.series.t}
            refX={result.series.x_analytical}
            refY={result.series.y_analytical}
            referenceLabel="Exact position at the numerical grid's times"
            speed={result.series.speed_numerical}
            launch={launchOf(result.parameters)}
            range={result.analytical.range}
            maxHeight={result.analytical.max_height}
            before={previous && flightOf(previous)}
          />
        )
      }
      visualisation={
        result && (
          <ProjectileCharts result={result} reference={referenceRun.response} previous={previous} />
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
  );
}
