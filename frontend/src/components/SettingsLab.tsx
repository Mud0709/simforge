"use client";

import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from "react";

import { ApiError, type ModelResponse, type SettingsPreset } from "@/lib/api/client";
import type { ModelId } from "@/lib/api/models";
import type { LessonPlan } from "@/lib/lessons/types";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { presetName } from "@/lib/presetName";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { useLesson } from "./Lesson";
import { Maths } from "./Maths";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { Reproducibility } from "./Reproducibility";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

/** Every model here runs its own checks. */
type Checked = Extract<ModelResponse, { checks: unknown[] }>;

/** One line of the results table: what, how much, and how it was obtained. */
export type ResultRow = readonly [string, string, string];

/**
 * A page whose settings are a plain list of numbers: presets, the form, the run and its results.
 * The model gives its scene, graphs and table.
 */
export function SettingsLab<R extends Checked>({
  model,
  fields,
  legend,
  simulate,
  listPresets,
  tryThis,
  scene,
  charts,
  rows,
  placeholder,
  lesson: plan,
}: {
  model: ModelId;
  fields: readonly NumericFieldSpec[];
  legend: string;
  simulate: (body: never) => Promise<R>;
  listPresets: () => Promise<SettingsPreset[]>;
  tryThis: readonly string[];
  /** Built once per run, so a form edit does not redraw it. */
  scene: (r: R) => ReactNode;
  charts: (r: R) => ReactNode;
  rows: (r: R) => readonly ResultRow[];
  placeholder: string;
  /** The page's lesson for a newcomer. */
  lesson: LessonPlan<R>;
}) {
  const models = useMemo(() => [model], [model]);
  const toValues = (r: Record<string, unknown>) =>
    Object.fromEntries(
      fields.map((f) => [f.name, String(typeof r[f.name] === "number" ? r[f.name] : f.default)]),
    );
  const [values, setValues] = useState<Record<string, string>>(() => toValues({}));
  const [presets, setPresets] = useState<SettingsPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<R | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify(values);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun<ModelId>(model, currentKey, setResult as never, setResultKey);
  const referenceRun = useReferenceRun();
  const reopened = useReopenedRun(models, (run) => setValues(toValues(run.inputs)));

  useEffect(() => {
    let current = true;
    listPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, [listPresets]);

  const errors = Object.fromEntries(
    fields.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan,
    defaults: toValues({}),
    values,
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
      const body = Object.fromEntries(fields.map((f) => [f.name, Number(values[f.name])]));
      setResult(await simulate({ ...body, ...lesson.unsaved } as never));
      setResultKey(key);
    } catch (err) {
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
        <legend>{legend}</legend>
        {fields.map((f) => (
          <NumberField
            key={f.name}
            field={f}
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
            setValues(toValues(p.request));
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

  const picture = useMemo(() => result && scene(result), [result, scene]);
  const graphs = useMemo(() => result && charts(result), [result, charts]);

  return (
    <Workspace
      lesson={lesson}
      tryThis={tryThis}
      fields={fields}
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
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={models} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={picture}
      visualisation={graphs}
      results={result && <Results rows={rows(result)} result={result} />}
      assumptions={
        result && (
          <>
            <p className="note">
              {result.model.name} · v{result.model.version}
            </p>
            <AssumptionsList assumptions={result.assumptions} />
          </>
        )
      }
      validation={
        result && (
          <>
            <ChecksTable checks={result.checks} />
            <Reproducibility metadata={result.metadata} />
          </>
        )
      }
      placeholders={{
        visualisation: placeholder,
        results: "The run's numbers appear here, each with how it was obtained.",
        assumptions: "The model's assumptions are listed with every run.",
        validation: "Every run checks itself against a second route to the same answer.",
      }}
    />
  );
}

function Results({ rows, result }: { rows: readonly ResultRow[]; result: ModelResponse }) {
  return (
    <>
      <div className="table-scroll">
        <table aria-label="Results">
          <thead>
            <tr>
              <th>Quantity</th>
              <th>Value</th>
              <th>How it was obtained</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([what, value, how]) => (
              <tr key={what}>
                <th scope="row">
                  <Maths text={what} />
                </th>
                <td>{value}</td>
                <td>
                  <Maths text={how} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CsvDownloads response={result} />
    </>
  );
}
