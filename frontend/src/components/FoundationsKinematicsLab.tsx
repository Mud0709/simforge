"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";

import {
  ApiError,
  type FoundationsKinematicsPreset,
  type FoundationsKinematicsResponse,
  listFoundationsKinematicsPresets,
  simulateFoundationsKinematics,
} from "@/lib/api/client";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  KINEMATICS_FIELDS,
  KINEMATICS_KINDS,
  type KinematicsKind,
  toKinematicsRequest,
  toKinematicsValues,
} from "@/lib/foundations/kinematics/fields";
import { KINEMATICS_LESSONS } from "@/lib/lessons/kinematics";
import { type LessonStep, progress } from "@/lib/lessons/types";
import { TRY_THIS_BY_CASE } from "@/lib/workspace/tryThis";
import {
  FoundationsKinematicsAssumptions,
  FoundationsKinematicsCharts,
  FoundationsKinematicsSummary,
  FoundationsKinematicsValidation,
  kinematicsScene,
} from "./FoundationsKinematicsResults";
import { Lesson, useLesson } from "./Lesson";
import { Letters } from "./Letters";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import {
  MoreSettings,
  STALE_INPUTS_NOTE,
  Workspace,
  runStatus,
  usePreviousRun,
  useShowAnswer,
} from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["physics.foundations.kinematics"] as const;

/** Air resistance is past the IB guide, so its settings wait in a fold. */
const AIR: readonly string[] = ["mass", "drag_coefficient"];

const WORKS_OUT: Record<KinematicsKind, string> = {
  line: "From these, the simulator works out {v}, the velocity at the end, and {s}, how far it ends from Start.",
  projectile:
    "From these, the simulator works out how long it flies, how high it goes and how far away it lands.",
};

type Stored = { setup?: Record<string, unknown> & { kind?: KinematicsKind } };

/** IB Foundations P1: kinematics and motion graphs (IB Physics A.1). */
export function FoundationsKinematicsLab() {
  const [kind, setKind] = useState<KinematicsKind>("line");
  const [values, setValues] = useState<Record<string, string>>(() =>
    toKinematicsValues("line", {}),
  );
  const [presets, setPresets] = useState<FoundationsKinematicsPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<FoundationsKinematicsResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([kind, values]);
  useStartingRun("physics.foundations.kinematics", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const load = (r: Stored) => {
    const k = r.setup?.kind ?? "line";
    setKind(k);
    setValues(toKinematicsValues(k, r.setup ?? {}));
  };

  const reopened = useReopenedRun(MODELS, (run) => load(run.inputs as Stored));

  useEffect(() => {
    let current = true;
    listFoundationsKinematicsPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const fields = KINEMATICS_FIELDS[kind];
  const examples = presets.filter((p) => ((p.request as Stored).setup?.kind ?? "line") === kind);
  const errors = Object.fromEntries(
    fields.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  async function run(values: Record<string, string>, save: boolean) {
    const key = JSON.stringify([kind, values]);
    setStatus("running");
    setApiError(null);
    try {
      const request = toKinematicsRequest(kind, values);
      const response = await simulateFoundationsKinematics(
        save ? request : { ...request, save_experiment: false },
      );
      setResult(response);
      setResultKey(key);
    } catch (err) {
      // The server refuses inputs outside the contract's bounds, and says why.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  // A lesson's runs are exercises, so they stay out of the list of saved runs.
  const lesson = useLesson(
    KINEMATICS_LESSONS[kind],
    (step: LessonStep<FoundationsKinematicsResponse>) => {
      setValues({ ...step.settings });
      setPresetNote(null);
      void run({ ...step.settings }, false);
    },
  );
  const learning = lesson.step !== null;
  const lessonCard = useShowAnswer<HTMLElement>(learning ? result : null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!hasErrors) void run(values, !learning);
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={`${kind}-${f.name}`}
      field={f}
      asked={lesson.step?.change === f.name}
      value={values[f.name] ?? ""}
      error={touched ? (errors[f.name] ?? null) : null}
      onChange={(v) => {
        setPresetNote(null);
        setValues((prev) => ({ ...prev, [f.name]: v }));
      }}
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
      {!learning && (
        <div className="presets" role="group" aria-label="Case">
          {KINEMATICS_KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              aria-pressed={kind === k.kind}
              onClick={() => {
                setKind(k.kind);
                setValues(toKinematicsValues(k.kind, {}));
                setPresetNote(null);
              }}
            >
              {k.label}
            </button>
          ))}
        </div>
      )}
      <fieldset>
        <legend>You can change</legend>
        {fields.filter((f) => !AIR.includes(f.name)).map(field)}
      </fieldset>
      {learning && (
        <button type="submit" className="lesson-run" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run"}
        </button>
      )}
      {!learning && (
        <p className="works-out">
          <Letters text={WORKS_OUT[kind]} />
        </p>
      )}
      {!learning && kind === "projectile" && (
        <MoreSettings
          title="Air resistance (beyond IB)"
          invalid={
            Number(values.drag_coefficient) !== 0 ||
            (touched && AIR.some((name) => errors[name] != null))
          }
        >
          {fields.filter((f) => AIR.includes(f.name)).map(field)}
        </MoreSettings>
      )}
      {!learning && examples.length > 0 && (
        <>
          <h3 className="examples-title">Or load an example</h3>
          <PresetButtons
            presets={examples.map((p) => ({
              name: presetName(p.id),
              load: () => {
                load(p.request as Stored);
                setPresetNote(p.note);
              },
            }))}
          />
          {presetNote && <p className="note">{presetNote}</p>}
        </>
      )}
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  const stale = result !== null && resultKey !== currentKey;

  // Built once per run, so a form edit does not redraw it.
  const scene = useMemo(() => result && kinematicsScene(result, previous), [result, previous]);

  return (
    <Workspace
      tryThis={TRY_THIS_BY_CASE.kinematics[kind]}
      cases={KINEMATICS_KINDS}
      fields={KINEMATICS_FIELDS[kind]}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run"}
        </button>
      }
      parameters={form}
      result={result}
      previous={previous}
      status={runStatus(status, result)}
      staleNote={stale ? STALE_INPUTS_NOTE : null}
      learning={lesson.step && (lesson.step.show ?? "picture")}
      lesson={
        <Lesson
          ref={lessonCard}
          lesson={lesson}
          progress={
            lesson.step && result && !stale
              ? progress(lesson.step, result.setup, result)
              : { at: "start" }
          }
        />
      }
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={scene}
      visualisation={result && <FoundationsKinematicsCharts result={result} />}
      results={result && <FoundationsKinematicsSummary result={result} />}
      assumptions={result && <FoundationsKinematicsAssumptions result={result} />}
      validation={result && <FoundationsKinematicsValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a case or a preset, then run. The s-t, v-t and a-t graphs, or the projectile's " +
          "path, its velocity components and an animation, appear here.",
        results:
          "The suvat results, the gradient and area read-outs, or the time of flight, range and " +
          "highest point.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks v² = u² + 2as, that area and gradient match the equations, and the " +
          "main lab's projectile solution.",
      }}
    />
  );
}
