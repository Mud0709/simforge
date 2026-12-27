"use client";

import { BEST_ANGLE_LESSON } from "@/lib/lessons/labPhysics";
import type { LessonPlan } from "@/lib/lessons/types";
import { useLesson } from "./Lesson";
import type { Data } from "plotly.js";
import { type Dispatch, type ReactNode, type SetStateAction, useMemo, useState } from "react";

import {
  ApiError,
  type AngleSweepResponse,
  type ProjectileParameters,
  runAngleSweep,
} from "@/lib/api/client";
import type { ResponseOf } from "@/lib/api/models";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { formatSig } from "@/lib/format";
import { PARAMETER_FIELDS, toProjectileParameters } from "@/lib/projectile/fields";
import { overlayFor, referenceTraces } from "@/lib/reference/overlay";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Bench, BenchDetails } from "./Bench";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { ComparisonTable } from "./ComparisonTable";
import { NumberField } from "./NumberField";
import { ReferenceNotice, ReferenceRunPanel, versionWarning } from "./ReferenceRunPanel";
import { ReopenedNote } from "./ReopenedNote";
import { useFields } from "./useFields";
import { type ReferenceRun, useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

/** The models whose response is a range-against-angle sweep. */
export type SweepModelId =
  "physics.projectile.angle_sweep" | "physics.projectile.quadratic_angle_sweep";
export type SweepResponse = ResponseOf[SweepModelId];

/**
 * What one sweep model brings to the shared panel (roadmap 2.2, D12): how to run it and how
 * its numbers are labelled. Everything else (the button, the chart, the stats layout, the
 * reference run and the CSV) is the same for every drag law.
 */
/** A sweep's lesson, and the settings above it that a step fills in. */
export interface SweepLesson<R> {
  plan: LessonPlan<R>;
  defaults: Record<string, string>;
  values: Record<string, string>;
  fill: (values: Record<string, string>) => void;
}

export interface SweepAdapter<R extends SweepResponse> {
  modelId: SweepModelId;
  tryThis: "bestAngle" | "bestAngleAir";
  /** Runs the sweep; `nAngles` is set only when the adapter has an `angles` field. */
  run: (nAngles?: number, unsaved?: { save_experiment?: false }) => Promise<R>;
  /** The computed range curve's name in the legend. */
  curveName: (sweep: R) => string;
  bestAngleLabel: (sweep: R) => string;
  bestAngleText: (sweep: R) => string;
  bestMarkerName: string;
  /** The exact drag-free range at the same angles, drawn dashed with its best angle marked. */
  vacuumCurve?: (sweep: R) => number[];
  /** More stats after the vacuum optimum, inside the same list. */
  extraStats?: (sweep: R) => ReactNode;
  /** More notes after the method note. */
  notes?: (sweep: R) => ReactNode;
  /** A field to choose the number of angles, from the contract; absent: the server's default. */
  angles?: NumericFieldSpec;
}

const RANGE = "#2563eb";
const BEST = "#ea580c";
const EXACT = "#64748b";

/**
 * Range against launch angle, and the angle that maximises it: the settings beside the curve.
 * Only the angle is varied. A reference sweep, if the page has one, is drawn faded under it,
 * and a sweep can be pinned.
 */
export function SweepPanel<R extends SweepResponse>({
  adapter,
  settings,
  inputsKey = "",
  valid = true,
  referenceRun,
  initialAngles,
  details,
  lesson: about,
}: {
  adapter: SweepAdapter<R>;
  /** The fields that set everything but the angle. */
  settings?: ReactNode;
  /** The settings as one string, to tell when a shown sweep no longer matches them. */
  inputsKey?: string;
  /** False while a setting is out of range: the sweep is not sent. */
  valid?: boolean;
  referenceRun?: ReferenceRun;
  /** The number of angles to start from (a reopened run's); else the contract's default. */
  initialAngles?: string;
  /** The sweep's checks, assumptions and run record, folded under the result. */
  details?: (sweep: R) => ReactNode;
  /** The page's lesson, with the settings it fills in. */
  lesson?: SweepLesson<R>;
}) {
  const [sweep, setSweep] = useState<R | null>(null);
  const [running, setRunning] = useState(false);
  const field = adapter.angles;
  const [angles, setAngles] = useState(initialAngles ?? String(field?.default ?? ""));
  const [touched, setTouched] = useState(false);
  const [sweptKey, setSweptKey] = useState<string | null>(null);
  const currentKey = `${inputsKey}|${angles}`;
  const [error, setError] = useRefusal(currentKey);
  // Which of the two sweeps R is depends on the adapter, so its setter fits the adapter's model.
  useStartingRun(
    adapter.modelId,
    currentKey,
    setSweep as Dispatch<SetStateAction<SweepResponse | null>>,
    setSweptKey,
  );
  const stale = sweep !== null && sweptKey !== currentKey;
  const lesson = useLesson({
    plan: about?.plan,
    defaults: { ...about?.defaults, n_angles: String(field?.default ?? "") },
    values: { ...about?.values, n_angles: angles },
    fill: (v) => {
      about?.fill(v);
      setAngles(v.n_angles ?? "");
    },
    result: sweep,
    stale,
  });
  const anglesError = field ? validateField(field, angles) : null;

  async function run() {
    setTouched(true);
    if (anglesError || !valid) return;
    const key = currentKey;
    setRunning(true);
    setError(null);
    try {
      const result = await adapter.run(field ? Number(angles) : undefined, lesson.unsaved);
      setSweep(result);
      setSweptKey(key);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
    }
  }

  const reference = referenceRun?.response ?? null;
  const data = useMemo<Data[]>(() => {
    if (!sweep) return [];
    const vacuum = adapter.vacuumCurve?.(sweep);
    return [
      ...referenceTraces(overlayFor(reference, adapter.modelId).range),
      {
        x: sweep.angles_deg,
        y: sweep.ranges,
        name: adapter.curveName(sweep),
        mode: "lines",
        line: { color: RANGE, width: 2 },
      },
      ...(vacuum
        ? [
            {
              x: sweep.angles_deg,
              y: vacuum,
              name: "With no air",
              mode: "lines",
              line: { color: EXACT, width: 2, dash: "dash" },
            } satisfies Data,
          ]
        : []),
      {
        x: [sweep.best_angle_deg],
        y: [sweep.best_range],
        name: adapter.bestMarkerName,
        mode: "markers",
        marker: { color: BEST, size: 10 },
      },
      ...(vacuum
        ? [
            {
              x: [sweep.vacuum_best_angle_deg],
              y: [sweep.vacuum_best_range],
              name: "Best angle, no air",
              mode: "markers",
              marker: { color: EXACT, size: 9, symbol: "diamond" },
            } satisfies Data,
          ]
        : []),
    ];
  }, [sweep, reference, adapter]);

  return (
    <section aria-label="Range against launch angle">
      <Bench
        lesson={lesson}
        tryThis={TRY_THIS[adapter.tryThis]}
        run={sweep}
        stale={stale}
        empty="Press Sweep launch angle to throw at every angle from 0° to 90°. The curve appears here."
        action={
          <button type="button" onClick={run} disabled={running}>
            {running ? "Sweeping…" : "Sweep launch angle"}
          </button>
        }
        error={error}
        controls={
          <>
            {settings}
            {field && (
              <NumberField
                field={field}
                value={angles}
                error={touched ? anglesError : null}
                onChange={setAngles}
              />
            )}
            {touched && !valid && (
              <p className="api-error" role="alert">
                A setting is out of range: fix it, then sweep.
              </p>
            )}
          </>
        }
      >
        {sweep && (
          <div className={stale ? "stale" : undefined}>
            {stale && (
              <p className="note" role="status" data-testid="sweep-stale">
                This sweep is for earlier settings. Sweep again to update it.
              </p>
            )}
            <PlotlyChart
              title="Range against launch angle"
              data={data}
              layout={{
                xaxis: { title: { text: "Launch angle (°)" }, range: [0, 90], dtick: 15 },
                yaxis: { title: { text: "Range (m)" }, rangemode: "tozero" },
              }}
            />
            <BenchDetails checks={sweep.checks}>
              <dl className="stats">
                <div>
                  <dt>{adapter.bestAngleLabel(sweep)}</dt>
                  <dd data-testid="best-angle">{adapter.bestAngleText(sweep)}</dd>
                </div>
                <div>
                  <dt>Maximum range</dt>
                  <dd data-testid="best-range">{formatSig(sweep.best_range, 6)} m</dd>
                </div>
                <div>
                  <dt>Best angle in a vacuum (formula)</dt>
                  <dd data-testid="vacuum-angle">
                    {sweep.vacuum_best_angle_deg.toFixed(2)}° ·{" "}
                    {formatSig(sweep.vacuum_best_range, 6)} m
                  </dd>
                </div>
                {adapter.extraStats?.(sweep)}
              </dl>
              {adapter.notes?.(sweep)}
              <p className="note">
                <Maths text={sweep.method_note} />
              </p>
              {referenceRun && <SweepReference referenceRun={referenceRun} sweep={sweep} />}
              <CsvDownloads response={sweep} />
              {details?.(sweep)}
            </BenchDetails>
          </div>
        )}
      </Bench>
    </section>
  );
}

const FIELDS = PARAMETER_FIELDS.filter((f) => f.name !== "launch_angle_deg");
const MODELS = ["physics.projectile.angle_sweep"] as const;

/** The best launch angle with linear drag (roadmap 1.5): exact ranges, so no solver. */
export function AngleSweepLab() {
  const form = useFields(FIELDS);
  const referenceRun = useReferenceRun();
  const reopened = useReopenedRun(MODELS, (run) => {
    form.load((run.inputs as { parameters: Record<string, number> }).parameters);
  });
  // The server ignores the launch angle: every angle is swept.
  const parameters = toProjectileParameters({ ...form.values, launch_angle_deg: "45" });
  return (
    <>
      <ReopenedNote reopened={reopened} testId="sweep-reopened" />
      <AngleSweepPanel
        parameters={parameters}
        settings={
          <fieldset>
            <legend>The throw</legend>
            {form.inputs}
          </fieldset>
        }
        valid={form.valid}
        lesson={{ plan: BEST_ANGLE_LESSON, ...form.asText }}
        referenceRun={referenceRun}
      />
      <SweepReferenceCard run={referenceRun} modelIds={MODELS} />
    </>
  );
}

export function AngleSweepPanel({
  parameters,
  settings,
  valid,
  referenceRun,
  lesson,
}: {
  parameters: ProjectileParameters;
  settings?: ReactNode;
  valid?: boolean;
  referenceRun?: ReferenceRun;
  lesson?: SweepLesson<AngleSweepResponse>;
}) {
  const inputsKey = JSON.stringify(parameters);
  const adapter = useMemo<SweepAdapter<AngleSweepResponse>>(
    () => ({
      modelId: "physics.projectile.angle_sweep",
      tryThis: "bestAngle",
      run: (_, unsaved) =>
        runAngleSweep({ parameters: JSON.parse(inputsKey) as ProjectileParameters, ...unsaved }),
      curveName: (s) => ((s.parameters.drag_coefficient ?? 0) > 0 ? "With air" : "With no air"),
      bestAngleLabel: (s) =>
        `Best angle${(s.parameters.drag_coefficient ?? 0) > 0 ? " (with drag)" : ""}`,
      bestAngleText: (s) => `${s.best_angle_deg.toFixed(2)}°`,
      bestMarkerName: "Best angle",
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
      details={(s) => <ChecksTable checks={s.checks} />}
    />
  );
}

/** The page's reference sweep, once one is chosen (or could not be loaded). */
export function SweepReferenceCard({
  run,
  modelIds,
}: {
  run: ReferenceRun;
  modelIds: readonly SweepModelId[];
}) {
  if (!run.reference) return null;
  return (
    <section className="card" aria-label="Reference run">
      <ReferenceNotice run={run} current={null} modelIds={modelIds} />
      <ReferenceRunPanel run={run} current={null} />
    </section>
  );
}

/**
 * The sweep's own pin control, a warning if a reference sweep ran on another version, and how
 * this sweep differs from a reference sweep.
 */
function SweepReference({
  referenceRun,
  sweep,
}: {
  referenceRun: ReferenceRun;
  sweep: SweepResponse;
}) {
  const ref = referenceRun.reference;
  const pinned = ref?.status === "ready" && ref.runId === sweep.metadata.run_id;
  const warning = versionWarning(referenceRun.response, sweep);
  return (
    <>
      {warning && <p className="api-error">{warning}</p>}
      {referenceRun.response && (
        <ComparisonTable reference={referenceRun.response} current={sweep} />
      )}
      {pinned ? (
        <p className="note">This sweep is the reference run.</p>
      ) : (
        <button type="button" className="secondary" onClick={() => referenceRun.pin(sweep)}>
          Pin sweep as reference run
        </button>
      )}
    </>
  );
}
