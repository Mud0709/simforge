"use client";

import { BEST_ANGLE_AIR_LESSON } from "@/lib/lessons/labPhysics";
import { type ReactNode, useMemo, useState } from "react";

import {
  type QuadraticAngleSweepResponse,
  type QuadraticDragParameters,
  type SolverSettings,
  runQuadraticAngleSweep,
} from "@/lib/api/client";
import { spec } from "@/lib/fields";
import { formatSig } from "@/lib/format";
import { SOLVER_FIELDS, SOLVER_METHODS } from "@/lib/projectile/fields";
import {
  QUADRATIC_PARAMETER_FIELDS,
  toQuadraticDragParameters,
} from "@/lib/projectile/quadraticFields";
import {
  type SweepAdapter,
  type SweepLesson,
  SweepPanel,
  SweepReferenceCard,
} from "./AngleSweepPanel";
import { ChecksTable } from "./ChecksTable";
import { Maths } from "./Maths";
import { Reproducibility } from "./Reproducibility";
import { ReopenedNote } from "./ReopenedNote";
import { useFields } from "./useFields";
import { type ReferenceRun, useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { MoreSettings } from "./Workspace";

/** The sweep's own checks (not aggregated from the 2.1 model's runs), by id. */
const SWEEP_OWN_CHECKS: readonly string[] = ["interior_peaks", "sweep_cost"];

const N_ANGLES = spec("QuadraticAngleSweepRequest", "n_angles", "Number of angles", "");

/** "42.98° ± 0.002° (estimate)": the uncertainty to one significant figure, labelled as what
 *  it is (an estimate, not a bound); just the angle when the model gives none (an edge). */
function bestAngleText(s: QuadraticAngleSweepResponse): string {
  const angle = `${s.best_angle_deg.toFixed(2)}°`;
  const u = s.best_angle_uncertainty_deg;
  return u === null ? angle : `${angle} ± ${formatSig(u, 1)}° (estimate)`;
}

const FIELDS = QUADRATIC_PARAMETER_FIELDS.filter((f) => f.name !== "launch_angle_deg");
const MODELS = ["physics.projectile.quadratic_angle_sweep"] as const;

/** The best launch angle in real air (roadmap 2.2), with its own settings. */
export function QuadraticAngleSweepLab() {
  const form = useFields(FIELDS);
  const tolerances = useFields(SOLVER_FIELDS);
  const [method, setMethod] = useState<SolverSettings["method"]>("DOP853");
  // A reopened sweep's number of angles; the key remounts the panel with it.
  const [angles, setAngles] = useState<{ key: number; value?: string }>({ key: 0 });
  const referenceRun = useReferenceRun();
  const reopened = useReopenedRun(MODELS, (run) => {
    const inputs = run.inputs as {
      parameters: Record<string, number>;
      solver: { method: SolverSettings["method"]; rtol: number; atol: number };
      n_angles: number;
    };
    form.load(inputs.parameters);
    tolerances.load({ rtol: inputs.solver.rtol, atol: inputs.solver.atol });
    setMethod(inputs.solver.method);
    setAngles((p) => ({ key: p.key + 1, value: String(inputs.n_angles) }));
  });
  return (
    <>
      <ReopenedNote reopened={reopened} testId="sweep-reopened" />
      <QuadraticAngleSweepPanel
        key={angles.key}
        // The server ignores the launch angle: every angle is swept.
        parameters={toQuadraticDragParameters({ ...form.values, launch_angle_deg: "45" })}
        solver={{
          method,
          rtol: Number(tolerances.values.rtol),
          atol: Number(tolerances.values.atol),
        }}
        settings={
          <>
            <fieldset>
              <legend>The throw</legend>
              {form.inputs}
            </fieldset>
            <MoreSettings title="Solver settings" invalid={!tolerances.valid}>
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
              {tolerances.inputs}
            </MoreSettings>
          </>
        }
        valid={form.valid && tolerances.valid}
        lesson={{ plan: BEST_ANGLE_AIR_LESSON, ...form.asText }}
        referenceRun={referenceRun}
        initialAngles={angles.value}
      />
      <SweepReferenceCard run={referenceRun} modelIds={MODELS} />
    </>
  );
}

/**
 * The quadratic-drag sweep (roadmap 2.2): every range is a numerical run, so the curve says
 * which solver made it, the best angle carries its estimated accuracy, and the exact
 * drag-free curve is drawn dashed for comparison.
 */
export function QuadraticAngleSweepPanel({
  parameters,
  solver,
  settings,
  valid,
  referenceRun,
  lesson,
  initialAngles,
}: {
  parameters: QuadraticDragParameters;
  solver: SolverSettings;
  settings?: ReactNode;
  valid?: boolean;
  referenceRun?: ReferenceRun;
  lesson?: SweepLesson<QuadraticAngleSweepResponse>;
  initialAngles?: string;
}) {
  const inputsKey = JSON.stringify({ parameters, solver });
  const adapter = useMemo<SweepAdapter<QuadraticAngleSweepResponse>>(
    () => ({
      modelId: "physics.projectile.quadratic_angle_sweep",
      tryThis: "bestAngleAir",
      run: (nAngles, unsaved) =>
        runQuadraticAngleSweep({
          ...(JSON.parse(inputsKey) as {
            parameters: QuadraticDragParameters;
            solver: SolverSettings;
          }),
          n_angles: nAngles,
          ...unsaved,
        }),
      curveName: (s) => (s.parameters.drag_constant ? "With air" : "Range"),
      bestAngleLabel: () => "Best angle (numerical)",
      bestAngleText,
      bestMarkerName: "Best angle",
      vacuumCurve: (s) => s.vacuum_ranges,
      extraStats: (s) => {
        const peaks = s.checks.find((c) => c.id === "interior_peaks");
        return (
          peaks && (
            <div>
              <dt>Interior peaks on the grid</dt>
              <dd data-testid="peak-count">{peaks.value}</dd>
            </div>
          )
        );
      },
      notes: (s) => (
        <p className="note">
          {s.best_angle_note} The solid curve is worked out in small steps. The dashed one is the
          same launch with no air, from the exact formula.
        </p>
      ),
      angles: N_ANGLES,
    }),
    [inputsKey],
  );
  return (
    <SweepPanel
      adapter={adapter}
      settings={settings}
      inputsKey={inputsKey}
      valid={valid}
      referenceRun={referenceRun}
      lesson={lesson}
      initialAngles={initialAngles}
      details={(s) => <QuadraticSweepValidation sweep={s} />}
    />
  );
}

/**
 * The sweep's checks: each 2.1 check over every run of the sweep
 * (passed only if every run passed, with the value and limit of the run closest to its limit),
 * the sweep's own (peaks on the grid, the work used), and the sweep's run record.
 */
export function QuadraticSweepValidation({ sweep }: { sweep: QuadraticAngleSweepResponse }) {
  // Found by id, not by position, so the note stays true if the server reorders its checks.
  const own = SWEEP_OWN_CHECKS.flatMap((id) => sweep.checks.find((c) => c.id === id)?.label ?? []);
  return (
    <section aria-labelledby="sweep-checks-heading">
      <h3 id="sweep-checks-heading">Angle sweep: checks over every run</h3>
      <ChecksTable checks={sweep.checks} />
      <p className="note">
        The sweep made {sweep.n_runs} runs of the quadratic-drag model. Each of that model&apos;s
        checks is taken over every run it applies to: it passes only if each of them passed, and
        shows the value and limit of the run closest to its limit, at the angle named below.
        {own.length > 0 && ` The sweep's own checks are ${own.join(" and ")}.`}
      </p>
      <ul className="note">
        {sweep.checks.map((c) => (
          <li key={c.id}>
            <strong>
              <Maths text={c.label} />.
            </strong>{" "}
            <Maths text={c.note ?? ""} />
          </li>
        ))}
      </ul>
      <Reproducibility metadata={sweep.metadata} />
    </section>
  );
}
