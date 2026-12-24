"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";

import {
  ApiError,
  type FoundationsShmPreset,
  type FoundationsShmResponse,
  listFoundationsShmPresets,
  simulateFoundationsShm,
} from "@/lib/api/client";
import { SHM_LESSONS } from "@/lib/lessons/ibOlder";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  SHM_FIELDS,
  SHM_KINDS,
  type ShmKind,
  toShmRequest,
  toShmValues,
} from "@/lib/foundations/shm/fields";
import { TRY_THIS_BY_CASE } from "@/lib/workspace/tryThis";
import {
  FoundationsShmAssumptions,
  FoundationsShmCharts,
  FoundationsShmSummary,
  FoundationsShmValidation,
  shmScene,
} from "./FoundationsShmResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["physics.foundations.shm"] as const;

type Stored = { setup?: Record<string, unknown> & { kind?: ShmKind } };

/** IB Foundations P5: simple harmonic motion of a spring or a pendulum (IB Physics C.1). */
export function FoundationsShmLab() {
  const [kind, setKind] = useState<ShmKind>("spring");
  const [values, setValues] = useState<Record<string, string>>(() => toShmValues("spring", {}));
  const [presets, setPresets] = useState<FoundationsShmPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<FoundationsShmResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([kind, values]);
  useStartingRun("physics.foundations.shm", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const load = (r: Stored) => {
    const k = r.setup?.kind ?? "spring";
    setKind(k);
    setValues(toShmValues(k, r.setup ?? {}));
  };

  const reopened = useReopenedRun(MODELS, (run) => load(run.inputs as Stored));

  useEffect(() => {
    let current = true;
    listFoundationsShmPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const fields = SHM_FIELDS[kind];
  const errors = Object.fromEntries(
    fields.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: SHM_LESSONS[kind],
    defaults: toShmValues(kind, {}),
    values: values,
    fill: (v) => {
      setValues(v);
      setPresetNote(null);
    },
    result,
    stale,
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(await simulateFoundationsShm({ ...toShmRequest(kind, values), ...lesson.unsaved }));
      setResultKey(key);
    } catch (err) {
      // The server refuses inputs outside the contract's bounds, and says why.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={`${kind}-${f.name}`}
      field={f}
      asked={lesson.asked === f.name}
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
      <div className="presets" role="group" aria-label="Case">
        {SHM_KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            aria-pressed={kind === k.kind}
            onClick={() => {
              setKind(k.kind);
              setValues(toShmValues(k.kind, {}));
              setPresetNote(null);
            }}
          >
            {k.label}
          </button>
        ))}
      </div>
      <fieldset>
        <legend>{SHM_KINDS.find((k) => k.kind === kind)?.label}</legend>
        {fields.map(field)}
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            load(p.request as Stored);
            setPresetNote(p.note);
          },
        }))}
      />
      {presetNote && <p className="note">{presetNote}</p>}
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  // Built once per run, so a form edit does not redraw it.
  const scene = useMemo(() => result && shmScene(result), [result]);

  return (
    <Workspace
      tryThis={TRY_THIS_BY_CASE.shm[kind]}
      cases={SHM_KINDS}
      fields={SHM_FIELDS[kind]}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run"}
        </button>
      }
      parameters={form}
      lesson={lesson}
      result={result}
      previous={previous}
      status={runStatus(status, result)}
      staleNote={stale ? STALE_INPUTS_NOTE : null}
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={scene}
      visualisation={result && <FoundationsShmCharts result={result} />}
      results={result && <FoundationsShmSummary result={result} />}
      assumptions={result && <FoundationsShmAssumptions result={result} />}
      validation={result && <FoundationsShmValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a case or a preset, then run. x, v and a against time, a = −ω²x as a straight " +
          "line, v against x, the energies, and the motion animated appear here.",
        results:
          "Angular frequency, period and frequency, and for HL the largest speed, the energy and " +
          "the start set by the phase angle, each marked SL or HL.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks the energy and speed relations, that the motion repeats after T, " +
          "the main lab's oscillator engine, and for the pendulum its exact period.",
      }}
    />
  );
}
