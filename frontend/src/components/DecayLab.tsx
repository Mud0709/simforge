"use client";

import { type FormEvent, useEffect, useState } from "react";

import {
  ApiError,
  type FoundationsDecayPreset,
  type FoundationsDecayResponse,
  listFoundationsDecayPresets,
  simulateFoundationsDecay,
} from "@/lib/api/client";
import { DECAY_LESSON } from "@/lib/lessons/ibOlder";
import { presetName } from "@/lib/presetName";
import { validateField } from "@/lib/fields";
import { DECAY_FIELDS, toDecayRequest, toDecayValues } from "@/lib/foundations/decay/fields";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { DecayAssumptions, DecayCharts, DecaySummary, DecayValidation } from "./DecayResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["physics.foundations.decay"] as const;
type Stored = Parameters<typeof toDecayValues>[0];

/** IB Foundations P10: radioactive decay as a random process (Physics E.3). */
export function DecayLab() {
  const [values, setValues] = useState<Record<string, string>>(() => toDecayValues({}));
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<FoundationsDecayResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const [presets, setPresets] = useState<FoundationsDecayPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const currentKey = JSON.stringify(values);
  useStartingRun("physics.foundations.decay", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) => setValues(toDecayValues(run.inputs as Stored)));

  useEffect(() => {
    let current = true;
    listFoundationsDecayPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const errors = Object.fromEntries(
    DECAY_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: DECAY_LESSON,
    defaults: toDecayValues({}),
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
      setResult(await simulateFoundationsDecay({ ...toDecayRequest(values), ...lesson.unsaved }));
      setResultKey(key);
    } catch (err) {
      // The server refuses inputs outside the contract (such as the work limit) and says why.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>The sample and the runs</legend>
        {DECAY_FIELDS.map((f) => (
          <NumberField
            key={f.name}
            field={f}
            asked={lesson.asked === f.name}
            value={values[f.name] ?? ""}
            error={touched ? (errors[f.name] ?? null) : null}
            onChange={(v) => {
              setPresetNote(null);
              setValues((prev) => ({ ...prev, [f.name]: v }));
            }}
          />
        ))}
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            setValues(toDecayValues(p.request as Stored));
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

  return (
    <Workspace
      tryThis={TRY_THIS.decay}
      fields={DECAY_FIELDS}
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
      visualisation={result && <DecayCharts result={result} />}
      results={result && <DecaySummary result={result} />}
      assumptions={result && <DecayAssumptions result={result} />}
      validation={result && <DecayValidation result={result} />}
      placeholders={{
        visualisation:
          "Run to see several random runs beside the expected exponential and the band most " +
          "runs stay inside, and the activity of one run.",
        results:
          "The half-life read from the random data three ways, beside the true value, and the " +
          "decay constant.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks that the decays add up, and tests the totals and the spread against " +
          "the exact binomial laws.",
      }}
    />
  );
}
