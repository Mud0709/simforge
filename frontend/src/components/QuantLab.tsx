"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import {
  type ColumnType,
  type Delimiter,
  type ProfileRequest,
  type ProfileResponse,
  type SampleId,
  type SampleInfo,
  listSampleDatasets,
  profileDataset,
} from "@/lib/api/client";
import { chosenFrom, requestError, useQuantData, isReal, sampleLabel } from "@/lib/quant/dataset";
import { DEFAULT_MARKERS } from "@/lib/quant/reopen";
import { isStartingRun } from "@/lib/starting/starting";
import { fileSizeProblem, fileToBase64, parseMarkers } from "@/lib/quant/upload";
import { DATASETS_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { QuantAssumptions, QuantCharts, QuantSummary, QuantValidation } from "./QuantResults";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { useLesson } from "./Lesson";
import { SaveRun } from "./RunName";
import { Setting } from "./Setting";
import { Workspace, runStatus } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

const PAGE_MODELS = ["quant.dataset_profile"] as const;
/** Cleaning runs are made on this page too, from the same import settings. */
const REOPENED_MODELS = [...PAGE_MODELS, "quant.data.clean"] as const;

/** Mirrors the server's default missing-value markers (which remain the authority). */
const DEFAULT_TEXT = DEFAULT_MARKERS.join(", ");

/** The position of income_gbp in the survey that the lesson works on. */
const INCOME = 3;

type Overrides = Record<number, ColumnType>;

/**
 * Everything that determines a profile, as one string. A result is shown as current only
 * while this matches the key it was computed with, so changed settings never pass as fresh.
 */
function settingsKey(
  source: string,
  delimiter: Delimiter,
  markers: string[],
  overrides: Overrides,
): string {
  const canonicalMarkers = [...new Set(markers)].sort();
  const canonicalOverrides = Object.entries(overrides)
    .map(([c, t]) => [Number(c), t] as const)
    .sort((a, b) => a[0] - b[0]);
  return JSON.stringify([source, delimiter, canonicalMarkers, canonicalOverrides]);
}

export function QuantLab() {
  const { dataset, setDataset, switchTo } = useQuantData();
  // Someone who comes here to change how their data is read finds it already chosen.
  const [given] = useState(dataset?.starting ? null : dataset);
  const [sourceKind, setSourceKind] = useState<"upload" | "sample">(given?.source.kind ?? "sample");
  const [samples, setSamples] = useState<SampleInfo[]>([]);
  const [sampleId, setSampleId] = useState<SampleId>(
    given?.source.kind === "sample" ? given.source.sample_id : "messy_survey",
  );
  const [file, setFile] = useState<File | null>(
    given?.source.kind === "upload" ? given.source.file : null,
  );
  const [fileVersion, setFileVersion] = useState(0);
  const [delimiter, setDelimiter] = useState<Delimiter>(given?.options.delimiter ?? "comma");
  const [markersText, setMarkersText] = useState(
    given?.options.missing_markers?.join(", ") ?? DEFAULT_TEXT,
  );
  const [overrides, setOverrides] = useState<Overrides>(() =>
    Object.fromEntries((given?.options.column_types ?? []).map((o) => [o.column, o.type])),
  );
  const [save, setSave] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<ProfileResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latestRequest = useRef(0);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(REOPENED_MODELS, (run) => {
    const inputs = run.inputs as {
      options: {
        delimiter: Delimiter;
        missing_markers: string[];
        column_types: { column: number; type: ColumnType }[];
      };
    };
    const steps = (run.inputs as { recipe?: { steps: number } }).recipe?.steps ?? 0;
    const recipeNote =
      steps > 0
        ? `Its ${steps}-step cleaning recipe is not stored either (it can hold values from the ` +
          "file): build it again on the Clean page."
        : undefined;
    const summary = run.summary as { source?: string; sample_id?: SampleId | null };
    setDelimiter(inputs.options.delimiter);
    setMarkersText(inputs.options.missing_markers.join(", "));
    setOverrides(Object.fromEntries(inputs.options.column_types.map((o) => [o.column, o.type])));
    if (summary.source === "sample" && summary.sample_id) {
      setSourceKind("sample");
      setSampleId(summary.sample_id);
      return recipeNote;
    }
    setSourceKind("upload");
    return (
      "This run profiled an uploaded file, which SimForge never stores: choose the same file " +
      `again.${recipeNote ? ` ${recipeNote}` : ""}`
    );
  });

  useEffect(() => {
    listSampleDatasets()
      .then(setSamples)
      .catch(() => setSamples([]));
  }, []);

  const source = sourceKind === "sample" ? `sample:${sampleId}` : `file:${fileVersion}`;
  const markers = parseMarkers(markersText);
  const currentKey = settingsKey(source, delimiter, markers, overrides);
  const [error, setError] = useRefusal(currentKey);
  // Someone who comes back with a file of their own must not see the sample's profile as its.
  useStartingRun("quant.dataset_profile", currentKey, setResult, setResultKey, given === null);
  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: DATASETS_LESSON,
    defaults: {
      source: "sample:messy_survey",
      delimiter: "comma",
      markers: [...DEFAULT_MARKERS].sort().join(", "),
      income: "",
      types: "{}",
    },
    values: {
      source,
      delimiter,
      // Any order will do.
      markers: [...markers].sort().join(", "),
      income: overrides[INCOME] ?? "",
      types: JSON.stringify({ ...overrides, [INCOME]: undefined }),
    },
    fill: (v) => {
      setSourceKind("sample");
      setSampleId("messy_survey");
      setFile(null);
      setDelimiter(v.delimiter as Delimiter);
      setMarkersText(v.markers!);
      setOverrides({});
    },
    result,
    stale,
  });
  // Overrides refer to column positions of the profiled table, so they only make sense while
  // the same file (or sample) is read with the same delimiter: a different delimiter splits
  // the rows into different columns.
  const sameTable =
    result !== null &&
    resultKey !== null &&
    (JSON.parse(resultKey) as [string])[0] === source && // the first part of `settingsKey`
    result.options.delimiter === delimiter;

  const runLabel = result && !isStartingRun(result) ? "Profile again" : "Profile dataset";

  /** Anything that changes which columns exist also discards the overrides. */
  function changeSource(next: () => void) {
    next();
    setOverrides({});
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (sourceKind === "upload") {
      if (!file) {
        setError("Choose a CSV file first.");
        return;
      }
      const tooBig = fileSizeProblem(file.size);
      if (tooBig) {
        setError(tooBig);
        return;
      }
    }
    // Claim the request number and disable the button *before* reading the file, so a
    // second click during a slow read is ignored and replies are ordered by click.
    const id = ++latestRequest.current;
    const key = currentKey;
    setStatus("running");
    try {
      let content_base64 = "";
      if (sourceKind === "upload" && file) {
        content_base64 = await fileToBase64(file);
      }
      const body: ProfileRequest = {
        source:
          sourceKind === "upload"
            ? { kind: "upload", content_base64 }
            : { kind: "sample", sample_id: sampleId },
        options: {
          delimiter,
          missing_markers: markers,
          column_types: Object.entries(overrides).map(([column, type]) => ({
            column: Number(column),
            type,
          })),
        },
        save_experiment: save,
        ...lesson.unsaved,
      };
      const response = await profileDataset(body);
      if (id !== latestRequest.current) return; // a newer request has started
      setResult(response);
      setResultKey(key);
      reopened.forget();
      const next = chosenFrom(response, {
        label: sourceKind === "upload" && file ? file.name : sampleLabel(sampleId),
        source:
          sourceKind === "upload" && file
            ? { kind: "upload", file }
            : { kind: "sample", sample_id: sampleId },
        options: body.options ?? {},
      });
      // Cleaning steps stay with their file: kept when only the way it is read has changed.
      if (dataset?.sha256 === next.sha256) setDataset(next);
      else switchTo(next);
    } catch (err) {
      if (id !== latestRequest.current) return;
      setError(requestError(err));
    } finally {
      if (id === latestRequest.current) setStatus("idle");
    }
  }

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Dataset import settings">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>Data</legend>
        <label className="checkbox">
          <input
            type="radio"
            name="source"
            checked={sourceKind === "sample"}
            onChange={() =>
              changeSource(() => {
                setSourceKind("sample");
                // The file input is unmounted, so a chosen file would be sent unseen later.
                setFile(null);
                setFileVersion((v) => v + 1);
              })
            }
          />
          Bundled sample
        </label>
        <label className="checkbox">
          <input
            type="radio"
            name="source"
            checked={sourceKind === "upload"}
            onChange={() => changeSource(() => setSourceKind("upload"))}
          />
          Upload a CSV file
        </label>
        {sourceKind === "sample" ? (
          <Setting name="source" plain="The table to read.">
            <label htmlFor="sample">Sample dataset</label>
            <select
              id="sample"
              value={sampleId}
              onChange={(e) => changeSource(() => setSampleId(e.target.value as SampleId))}
            >
              {(samples.length
                ? samples
                : [{ id: "messy_survey", title: "Survey (deliberately messy)", description: "" }]
              ).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <p className="note">
              {isReal(sampleId) ? "Real data." : "Invented data."}{" "}
              {samples.find((s) => s.id === sampleId)?.description}
            </p>
          </Setting>
        ) : (
          <div className="field">
            <label htmlFor="file">CSV file (UTF-8, at most 2 MiB)</label>
            <input
              id="file"
              type="file"
              accept=".csv,text/csv,text/plain"
              // A browser reports no change when the same file is chosen again, which is what
              // someone does after editing it. Emptying the box first makes it one.
              onClick={(e) => (e.currentTarget.value = "")}
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                if (!chosen) return; // closed without choosing: the file before stays
                changeSource(() => {
                  setFile(chosen);
                  setFileVersion((v) => v + 1);
                });
              }}
              aria-describedby="file-chosen"
            />
            <p className="note" id="file-chosen">
              {file ? `Using ${file.name}.` : "No file chosen yet."}
            </p>
            <p className="note">
              The file is sent for this profile only and is not stored on the server. It stays in
              this browser tab until you reload or choose another file.
            </p>
          </div>
        )}
      </fieldset>
      <fieldset>
        <legend>Reading the file</legend>
        <Setting name="delimiter" plain="The sign between two cells of a row.">
          <label htmlFor="delimiter">Delimiter</label>
          <select
            id="delimiter"
            value={delimiter}
            onChange={(e) => changeSource(() => setDelimiter(e.target.value as Delimiter))}
          >
            <option value="comma">Comma ( , )</option>
            <option value="semicolon">Semicolon ( ; )</option>
            <option value="tab">Tab</option>
          </select>
        </Setting>
        <Setting name="markers" plain="The words that mean “no answer”.">
          <label htmlFor="markers">Missing-value markers</label>
          <input
            id="markers"
            type="text"
            value={markersText}
            onChange={(e) => setMarkersText(e.target.value)}
            aria-describedby="markers-help"
          />
          <p className="note" id="markers-help">
            Comma-separated, case-sensitive. Empty cells are always missing. Remove NA if it means
            something in your data (it is Namibia&rsquo;s country code).
          </p>
        </Setting>
      </fieldset>
      {sameTable && result && (
        <fieldset>
          <legend>Column types</legend>
          <p className="note">
            Change a type if the inference is wrong. Values that do not fit are counted as invalid,
            never converted.
          </p>
          {result.columns.map((c) => (
            <Setting key={c.index} name={c.index === INCOME ? "income" : `type${c.index}`}>
              <label htmlFor={`type-${c.index}`}>{c.name}</label>
              <select
                id={`type-${c.index}`}
                value={overrides[c.index] ?? ""}
                onChange={(e) => {
                  const value = e.target.value as ColumnType | "";
                  setOverrides((prev) => {
                    const next = { ...prev };
                    if (value === "") delete next[c.index];
                    else next[c.index] = value;
                    return next;
                  });
                }}
              >
                <option value="">As inferred ({c.inferred_type})</option>
                <option value="numeric">numeric</option>
                <option value="date">date</option>
                <option value="categorical">categorical</option>
              </select>
            </Setting>
          ))}
        </fieldset>
      )}
      <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
      {error && (
        <p className="api-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );

  return (
    <Workspace
      lesson={lesson}
      tryThis={TRY_THIS.datasets}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Profiling…" : runLabel}
        </button>
      }
      parameters={form}
      result={result}
      status={runStatus(status, result)}
      staleNote={
        stale
          ? `The settings or the data have changed since this profile was made. Press “${runLabel}” to ` +
            "update it; the results below are for the previous settings."
          : null
      }
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={PAGE_MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      visualisation={result && <QuantCharts key={result.metadata.run_id} result={result} />}
      results={result && <QuantSummary result={result} />}
      assumptions={result && <QuantAssumptions result={result} />}
      validation={result && <QuantValidation result={result} />}
      placeholders={{
        visualisation: "Press Profile dataset to see each column and where values are missing.",
        results:
          "Row and column counts, types, missing values, duplicates and summaries appear here.",
        assumptions: "The rules for reading each cell appear here.",
        validation: "Checks that every cell was counted once appear here.",
      }}
    />
  );
}
