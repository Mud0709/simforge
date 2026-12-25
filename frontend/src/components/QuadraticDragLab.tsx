"use client";

import { type FormEvent, useState } from "react";

import { QUADRATIC_LESSON } from "@/lib/lessons/labPhysics";
import { pick } from "@/lib/lessons/rows";
import {
  ApiError,
  type QuadraticDragResponse,
  type SolverSettings,
  simulateQuadraticDrag,
} from "@/lib/api/client";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { SOLVER_FIELDS, SOLVER_METHODS } from "@/lib/projectile/fields";
import {
  QUADRATIC_PARAMETER_FIELDS,
  QUADRATIC_WIND_FIELD,
  toQuadraticFlightParameters,
} from "@/lib/projectile/quadraticFields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { LaunchStage, launchOf } from "./animation/LaunchStage";
import { RunBar } from "./playback";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { ProjectileScene } from "./animation/ProjectileScene";
import {
  QuadraticDragAssumptions,
  QuadraticDragCharts,
  QuadraticDragSummary,
  QuadraticDragValidation,
} from "./QuadraticDragResults";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { MoreSettings, STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

type FormValues = Record<string, string>;

const ALL_FIELDS: readonly NumericFieldSpec[] = [
  ...QUADRATIC_PARAMETER_FIELDS,
  QUADRATIC_WIND_FIELD,
  ...SOLVER_FIELDS,
];
const INITIAL_VALUES: FormValues = Object.fromEntries(
  ALL_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["physics.projectile.quadratic_drag"] as const;

/** A finished run as the dotted path the next launch is compared with. */
const flightOf = (r: QuadraticDragResponse) => ({
  x: r.series.x,
  y: r.series.y,
  range: r.numerical.range,
});

export function QuadraticDragLab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [method, setMethod] = useState<SolverSettings["method"]>("DOP853");
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<QuadraticDragResponse | null>(null);
  const previous = usePreviousRun(result);
  // The result is current only while the form still matches the inputs it came from.
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([values, method]);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("physics.projectile.quadratic_drag", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(PAGE_MODELS, (run) => {
    const inputs = run.inputs as {
      parameters: Record<string, number>;
      solver: { method: SolverSettings["method"]; rtol: number; atol: number };
    };
    const stored: Record<string, number | undefined> = {
      ...inputs.parameters,
      rtol: inputs.solver.rtol,
      atol: inputs.solver.atol,
    };
    setValues((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([k, v]) => [k, stored[k] === undefined ? v : String(stored[k])]),
      ),
    );
    setMethod(inputs.solver.method);
  });

  const errors = Object.fromEntries(
    ALL_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: QUADRATIC_LESSON,
    defaults: { ...INITIAL_VALUES, method: "DOP853" },
    values: { ...values, method: String(method) },
    fill: (v) => {
      setValues((prev) => pick(v, prev));
      setMethod(v.method as SolverSettings["method"]);
    },
    result,
    stale,
  });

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
        await simulateQuadraticDrag({
          parameters: toQuadraticFlightParameters(values),
          solver: { method, rtol: num("rtol"), atol: num("atol") },
          ...lesson.unsaved,
        }),
      );
      setResultKey(key);
    } catch (err) {
      // The server checks the combined rules (drag rate, atol against min(v0, v_t), a
      // resolvable flight) and says why it refused; its message is shown as it is.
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
        {QUADRATIC_PARAMETER_FIELDS.map(field)}
        {field(QUADRATIC_WIND_FIELD)}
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

  return (
    <Workspace
      lesson={lesson}
      tryThis={TRY_THIS.quadraticDrag}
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
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={PAGE_MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={
        !result || stale ? (
          <>
            <LaunchStage
              label="The launcher, aimed with the current settings"
              title="The launcher; drag the arrow or use the settings to aim it"
              launch={launchOf(toQuadraticFlightParameters(values))}
              before={result && flightOf(result)}
              onAim={({ speed, angle }) =>
                setValues((prev) => ({
                  ...prev,
                  initial_speed: String(speed),
                  launch_angle_deg: String(angle),
                }))
              }
            />
            <RunBar />
          </>
        ) : (
          <ProjectileScene
            key={result.metadata.run_id}
            t={result.series.t}
            x={result.series.x}
            y={result.series.y}
            refT={result.series.vacuum_t}
            refX={result.series.vacuum_x}
            refY={result.series.vacuum_y}
            referenceLabel="No air, exact"
            ghostLabel="no air"
            speed={result.series.speed}
            launch={launchOf(result.parameters)}
            range={result.numerical.range}
            maxHeight={result.numerical.max_height}
            before={previous && flightOf(previous)}
          />
        )
      }
      visualisation={
        result && (
          <QuadraticDragCharts
            result={result}
            reference={referenceRun.response}
            previous={previous}
          />
        )
      }
      results={result && <QuadraticDragSummary result={result} />}
      assumptions={result && <QuadraticDragAssumptions result={result} />}
      validation={result && <QuadraticDragValidation result={result} />}
      placeholders={{
        visualisation:
          "Press Launch. The path with and without air, the speed and the energy appear here.",
        results:
          "Flight time, range, maximum height and impact speed from the numerical solution, " +
          "the exact terminal speed, and the same launch with no air.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Quadratic drag has no exact 2-D solution, so each run is checked against what must " +
          "hold anyway (energy balance, a conserved quantity, proved bounds) and, for a " +
          "vertical launch, against the exact vertical flight.",
      }}
    />
  );
}
