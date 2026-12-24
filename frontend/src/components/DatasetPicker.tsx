"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  type ParseOptions,
  type RecipeStep,
  type SampleId,
  profileDataset,
} from "@/lib/api/client";
import {
  type ChosenDataset,
  SAMPLE_TITLES,
  chosenFrom,
  isReal,
  loadSample,
  requestError,
  requestSource,
  useQuantData,
} from "@/lib/quant/dataset";
import { separatorOf } from "@/lib/quant/guess";
import { columnsAfter } from "@/lib/quant/names";
import { usedBy } from "@/lib/quant/reopen";
import { fileSizeProblem } from "@/lib/quant/upload";
import { opensSavedRun } from "@/lib/starting/starting";
import type { Reopened } from "./useReopenedRun";

const SAMPLES = Object.keys(SAMPLE_TITLES) as SampleId[];

/** What a saved run says about the file it used. */
type StoredFile = { source?: string; sample_id?: SampleId | null };

/** Reads a file of the reader's own. Nothing is saved. */
async function loadFile(file: File, saved: ParseOptions | null): Promise<ChosenDataset> {
  const delimiter = separatorOf((await file.slice(0, 4096).text()).split(/\r?\n/)[0] ?? "");
  const chosen = {
    label: file.name,
    source: { kind: "upload", file } as const,
    options: saved ?? (delimiter === "comma" ? {} : { delimiter }),
  };
  // `requestSource` turns the file into bytes, and says so plainly if it can't be read.
  const source = await requestSource({ ...chosen, sha256: "", columns: [] });
  const profile = await profileDataset({
    source,
    options: chosen.options,
    save_experiment: false,
  });
  return chosenFrom(profile, chosen);
}

/**
 * Changes the data on the page that uses it: a built-in sample or a file of the reader's own. The
 * page fills in its columns (`onPick`) and says which, and the result on screen stays, marked as
 * the previous data's, until the page is run again.
 */
export function DatasetPicker({
  testId,
  doing,
  stale,
  reopened,
  onPick,
  children,
}: {
  /** For the name of the data in use. */
  testId: string;
  /** What the page does to the data, e.g. "Backtesting". */
  doing: string;
  /** The result shown belongs to other data or settings. */
  stale: boolean;
  reopened?: Reopened;
  /** Fills in the page's settings for this data, and says what it filled in. */
  onPick?: (d: ChosenDataset, columns: string[]) => string;
  /** Where else this data can be used. */
  children?: ReactNode;
}) {
  const { dataset, recipe, own, switchTo } = useQuantData();
  const id = useId();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{
    note: string;
    sha256: string;
    before: string | null;
  } | null>(null);
  const latest = useRef(0);
  useEffect(
    () => () => {
      latest.current = -1; // a reply that comes after leaving the page changes nothing
    },
    [],
  );
  const run = reopened?.run ?? null;
  const stored = run?.summary as StoredFile | undefined;
  const savedOptions = (run?.inputs as { options?: ParseOptions } | undefined)?.options ?? null;

  /** Fills the page in for this data, and returns what to tell the reader. */
  function fillIn(next: ChosenDataset, steps: RecipeStep[]): string {
    const notes: string[] = [];
    if (run && usedBy(run, next)) {
      reopened?.again();
      notes.push("This is the data the saved run used, so its columns are filled in.");
    } else {
      if (run) notes.push("This isn't the data the saved run used.");
      const filled = onPick?.(next, columnsAfter(next.columns, steps));
      if (filled) notes.push(filled);
    }
    if (next.options.delimiter && next.options.delimiter !== "comma")
      notes.push(`Its columns are separated by ${next.options.delimiter}s.`);
    return notes.join(" ");
  }

  // Data chosen elsewhere (another page, or this one before it had any) is filled in here too. A
  // sample the page opened by itself has been already, and a saved run's own settings stay.
  const arrive = useRef(fillIn);
  useEffect(() => {
    arrive.current = fillIn;
  });
  useEffect(() => {
    if (!dataset?.numbers || dataset.starting) return;
    if (run ? !usedBy(run, dataset) : opensSavedRun()) return;
    let current = true;
    void Promise.resolve().then(() => {
      if (current)
        setPicked({ note: arrive.current(dataset, recipe), sha256: dataset.sha256, before: null });
    });
    return () => {
      current = false;
    };
    // Once, when the page first has data to show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function apply(next: ChosenDataset) {
    const steps = flushSync(() => switchTo(next));
    if (!dataset) return; // the page's form opens now, with a picker that fills it in
    const notes = [fillIn(next, steps)];
    if (steps.length > 0) notes.push("Its cleaning steps are back on.");
    else if (recipe.length > 0)
      notes.push("The cleaning steps belong to the previous data, so they are off.");
    setPicked({ note: notes.join(" ").trim(), sha256: next.sha256, before: dataset.label });
  }

  async function load(name: string, get: () => Promise<ChosenDataset>) {
    const request = ++latest.current;
    setLoading(name);
    setError(null);
    try {
      const next = await get();
      if (request === latest.current) apply(next);
    } catch (err) {
      if (request === latest.current) setError(requestError(err));
    } finally {
      if (request === latest.current) setLoading(null);
    }
  }

  function pickSample(sample: SampleId) {
    const options = stored?.source === "sample" && stored.sample_id === sample && savedOptions;
    void load(SAMPLE_TITLES[sample], () => loadSample(sample, options || {}));
  }

  function pickFile(file: File) {
    const tooBig = fileSizeProblem(file.size);
    if (tooBig) {
      latest.current += 1; // an earlier choice still loading gives way to this one
      setLoading(null);
      setError(tooBig);
      return;
    }
    void load(file.name, () => loadFile(file, stored?.source === "upload" ? savedOptions : null));
  }

  const value = !dataset ? "" : dataset.source.kind === "sample" ? dataset.source.sample_id : "own";
  const options = (real: boolean) =>
    SAMPLES.filter((s) => isReal(s) === real).map((s) => (
      <option key={s} value={s}>
        {SAMPLE_TITLES[s]}
      </option>
    ));
  return (
    <div className="dataset-picker">
      <div className="field">
        <label htmlFor={id}>Data</label>
        <select
          id={id}
          value={value}
          aria-busy={loading !== null}
          onChange={(e) => {
            if (e.target.value === "") return;
            if (e.target.value !== "own") pickSample(e.target.value as SampleId);
            else if (own) void load(own.label, () => Promise.resolve(own));
          }}
        >
          {!dataset && <option value="">Choose data</option>}
          {own && (
            <optgroup label="Your file">
              <option value="own">{own.label}</option>
            </optgroup>
          )}
          <optgroup label="Real data">{options(true)}</optgroup>
          <optgroup label="Invented data">{options(false)}</optgroup>
        </select>
      </div>
      <p className="dataset-own">
        <label className="file-button">
          Use my own CSV file
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            // Emptied first, so choosing the same file again after editing it counts as a change.
            onClick={(e) => (e.currentTarget.value = "")}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) pickFile(file);
            }}
          />
        </label>{" "}
        <span className="note">Up to 2 MiB. The server doesn&rsquo;t keep it.</span>
      </p>
      {dataset && (
        <p>
          {doing} <strong data-testid={testId}>{dataset.label}</strong>
          {recipe.length > 0
            ? `, cleaned in ${recipe.length} step${recipe.length === 1 ? "" : "s"}`
            : ""}
          . <Link href="/quant/datasets">Change how the file is read</Link>
          {testId !== "clean-dataset" && (
            <>
              {children ? ", " : " or "}
              <Link href="/quant/clean">clean it</Link>
            </>
          )}
          {children}.
        </p>
      )}
      <div aria-live="polite" data-testid="dataset-picked">
        {loading !== null ? (
          <p className="note">Loading {loading}…</p>
        ) : (
          picked?.note &&
          picked.sha256 === dataset?.sha256 && (
            <p className="note">
              {picked.note}
              {stale && picked.before && ` The result shown is still from ${picked.before}.`}
            </p>
          )
        )}
      </div>
      {error && (
        <p className="api-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
