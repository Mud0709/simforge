"use client";

import { type FormEvent, useState } from "react";

import { ApiError, type DescriptiveResponse, runDescriptive } from "@/lib/api/client";
import { DESCRIPTIVE_LESSON } from "@/lib/lessons/ibOlder";
import { validateField } from "@/lib/fields";
import {
  DATA_PRESETS,
  TRANSFORM_FIELDS,
  classWidthError,
  formatValues,
  decimalCommaWarning,
  parseValues,
  toDescriptiveRequest,
} from "@/lib/foundations/quant/descriptive";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import {
  DescriptiveAssumptions,
  DescriptiveCharts,
  DescriptiveSummary,
  DescriptiveValidation,
} from "./DescriptiveResults";
import { useLesson } from "./Lesson";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

const MODELS = ["quant.foundations.descriptive"] as const;
const FIRST = DATA_PRESETS[0]!;

const defaultFields = () =>
  ({
    ...Object.fromEntries(TRANSFORM_FIELDS.map((f) => [f.name, String(f.default)])),
    class_width: "",
  }) as Record<string, string>;

/** IB Foundations Q1: describing a data set with the IB conventions. */
export function DescriptiveLab() {
  const [text, setText] = useState(() => formatValues(FIRST.values));
  const [fields, setFields] = useState<Record<string, string>>(defaultFields);
  const [presetNote, setPresetNote] = useState<string | null>(FIRST.note);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<DescriptiveResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify([text, fields]);
  useStartingRun("quant.foundations.descriptive", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) => {
    const inputs = run.inputs as {
      values: number[];
      scale: number;
      shift: number;
      class_width?: number;
    };
    setText(formatValues(inputs.values));
    setFields({
      scale: String(inputs.scale),
      shift: String(inputs.shift),
      class_width: String(inputs.class_width ?? ""),
    });
    setPresetNote(null);
  });

  const parsed = parseValues(text);
  const errors = Object.fromEntries(
    TRANSFORM_FIELDS.map((f) => [f.name, validateField(f, fields[f.name] ?? "")]),
  );
  const widthError = classWidthError(fields.class_width ?? "");
  const hasErrors =
    parsed.error !== null || widthError !== null || Object.values(errors).some((e) => e !== null);

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: DESCRIPTIVE_LESSON,
    defaults: { values: formatValues(FIRST.values), ...defaultFields() },
    values: { values: text, ...fields },
    fill: (v) => {
      const { values, ...rest } = v;
      setText(values!);
      setFields(rest);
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
      setResult(
        await runDescriptive({ ...toDescriptiveRequest(parsed.values, fields), ...lesson.unsaved }),
      );
      setResultKey(key);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Data and transformation">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>
          Data (2 to 1000 values, separated by commas, spaces or new lines; use a point for
          decimals)
        </legend>
        <div className={lesson.asked === "values" ? "field asked" : "field"}>
          <label htmlFor="descriptive-values">Values</label>
          <textarea
            id="descriptive-values"
            rows={4}
            value={text}
            aria-invalid={touched && parsed.error !== null}
            onChange={(e) => {
              setPresetNote(null);
              setText(e.target.value);
            }}
          />
        </div>
        <p className="note">{parsed.values.length} values read.</p>
        {decimalCommaWarning(text) && (
          <p className="note" role="status" data-testid="decimal-comma">
            {decimalCommaWarning(text)}
          </p>
        )}
        {touched && parsed.error && (
          <p className="field-error" role="alert">
            {parsed.error}
          </p>
        )}
      </fieldset>
      <fieldset>
        <legend>Group the data</legend>
        <div className="field number">
          <label htmlFor="class-width">Class width</label>
          <input
            id="class-width"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="auto"
            value={fields.class_width}
            style={{ width: "calc(8ch + 14px)" }}
            aria-invalid={touched && widthError !== null}
            onChange={(e) => setFields((prev) => ({ ...prev, class_width: e.target.value }))}
          />
          {touched && widthError && (
            <p className="field-error" role="alert">
              {widthError}
            </p>
          )}
        </div>
        <p className="note">For the histogram. Leave it empty and a round width is chosen.</p>
      </fieldset>
      <fieldset>
        <legend>Transform the data: y = a x + b</legend>
        {TRANSFORM_FIELDS.map((f) => (
          <NumberField
            key={f.name}
            field={f}
            asked={lesson.asked === f.name}
            value={fields[f.name] ?? ""}
            error={touched ? (errors[f.name] ?? null) : null}
            onChange={(v) => setFields((prev) => ({ ...prev, [f.name]: v }))}
          />
        ))}
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        label="Example data sets"
        presets={DATA_PRESETS.map((p) => ({
          name: p.label,
          load: () => {
            setText(formatValues(p.values));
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
      tryThis={TRY_THIS.descriptive}
      fields={TRANSFORM_FIELDS}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Calculating…" : "Describe the data"}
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
      visualisation={result && <DescriptiveCharts result={result} />}
      results={result && <DescriptiveSummary result={result} />}
      assumptions={result && <DescriptiveAssumptions result={result} />}
      validation={result && <DescriptiveValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick an example or type your own data, then press Describe. A box plot with the " +
          "outlier fences and every value appears here.",
        results:
          "The mean, median, mode, quartiles, standard deviation and outliers, under the IB's " +
          "conventions and the interpolated ones side by side, and the effect of y = a x + b.",
        assumptions: "The conventions used are listed with every run.",
        validation:
          "Each run checks the exact results against independent float calculations and " +
          "checks that the transformation rules hold exactly.",
      }}
    />
  );
}
