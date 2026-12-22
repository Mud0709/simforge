"use client";

import { type FormEvent, useEffect, useState } from "react";

import {
  ApiError,
  type FoundationsGraphingPreset,
  type FoundationsGraphingResponse,
  listFoundationsGraphingPresets,
  simulateFoundationsGraphing,
} from "@/lib/api/client";
import {
  DEFAULT_POINTS,
  type GraphPoint,
  formatPoints,
  parsePoints,
} from "@/lib/foundations/uncertainty/fields";
import { presetName } from "@/lib/presetName";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import {
  GraphingAssumptions,
  GraphingChart,
  GraphingSummary,
  GraphingValidation,
} from "./GraphingResults";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";

const MODELS = ["physics.foundations.graphing"] as const;

function pointsOf(inputs: unknown): readonly GraphPoint[] {
  const p = (inputs as { points?: GraphPoint[] } | null)?.points;
  return Array.isArray(p) ? p : DEFAULT_POINTS;
}

/** IB Foundations P11, part 2: graphs with error bars (Physics Tool 3). */
export function GraphingLab() {
  const [text, setText] = useState(() => formatPoints(DEFAULT_POINTS));
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<FoundationsGraphingResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const [presets, setPresets] = useState<FoundationsGraphingPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  const referenceRun = useReferenceRun();
  const parsed = parsePoints(text);
  const currentKey = JSON.stringify(parsed.points);

  const reopened = useReopenedRun(MODELS, (run) => setText(formatPoints(pointsOf(run.inputs))));

  useEffect(() => {
    let current = true;
    listFoundationsGraphingPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (parsed.errors.length > 0) return;
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(await simulateFoundationsGraphing({ points: parsed.points }));
      setResultKey(key);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const formView = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      {presets.length > 0 && (
        <div className="presets" role="group" aria-label="Presets">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setText(formatPoints(pointsOf(p.request)));
                setPresetNote(p.note);
              }}
            >
              {presetName(p.id)}
            </button>
          ))}
        </div>
      )}
      {presetNote && <p className="note">{presetNote}</p>}
      <fieldset>
        <legend>The data</legend>
        <div className="field">
          <label htmlFor="graphing-points">Points: one per line, x, y, Δy</label>
          <textarea
            id="graphing-points"
            rows={10}
            value={text}
            spellCheck={false}
            aria-invalid={touched && parsed.errors.length > 0}
            aria-describedby={
              touched && parsed.errors.length > 0
                ? "graphing-points-help graphing-points-errors"
                : "graphing-points-help"
            }
            onChange={(e) => {
              setPresetNote(null);
              setText(e.target.value);
            }}
          />
          <p id="graphing-points-help" className="note">
            3 to 50 points, in any order; commas, spaces or tabs between the numbers (you can paste
            three columns, x, y and Δy, from a spreadsheet).
          </p>
          {touched && parsed.errors.length > 0 && (
            <div id="graphing-points-errors" role="alert">
              {parsed.errors.map((m) => (
                <p key={m} className="field-error">
                  {m}
                </p>
              ))}
            </div>
          )}
        </div>
      </fieldset>
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  return (
    <Workspace
      tryThis={TRY_THIS.graphing}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run"}
        </button>
      }
      parameters={formView}
      result={result}
      previous={previous}
      status={runStatus(status, result)}
      staleNote={result && resultKey !== currentKey ? STALE_INPUTS_NOTE : null}
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      visualisation={result && <GraphingChart result={result} />}
      results={result && <GraphingSummary result={result} />}
      assumptions={result && <GraphingAssumptions result={result} />}
      validation={result && <GraphingValidation result={result} />}
      placeholders={{
        visualisation:
          "Run to see the points with their error bars, the maximum- and minimum-gradient lines " +
          "through every bar, and the best-fit line.",
        results: "The gradient and intercept with their uncertainties, two ways.",
        assumptions: "The model's assumptions are listed with every run.",
        validation: "Each run checks that its lines really pass through every bar.",
      }}
    />
  );
}
