"use client";

import { useEffect, useRef, useState } from "react";

import {
  type CleanResponse,
  type ProfileResponse,
  type RecipeStep,
  cleanDataset,
} from "@/lib/api/client";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { sameSettings } from "@/lib/quant/reopen";
import { startingRun } from "@/lib/starting/starting";
import { CLEAN_LESSON } from "@/lib/lessons/labQuant";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { DatasetPicker } from "./DatasetPicker";
import { Bench, BenchDetails } from "./Bench";
import { QuantCharts, QuantSummary, QuantValidation } from "./QuantResults";
import { RecipeEditor, opLabel } from "./RecipeEditor";
import { useLesson } from "./Lesson";
import { NeedsData } from "./NeedsData";
import { SaveRun } from "./RunName";
import { useLessonData } from "./useLessonData";
import { useStartingSample } from "./useStartingSample";
import { useRefusal } from "./useRefusal";

/** The cleaned response in the shape the profile's summary view reads. */
function asProfile(r: CleanResponse): ProfileResponse {
  return { ...r, blank_lines_skipped: 0 };
}

/**
 * Roadmap 5.1: a cleaning recipe applied to the chosen dataset, with a log of what each
 * step did and the cleaned table's profile. The file and recipe stay in this browser's memory.
 */
export function CleanPanel() {
  const { dataset, recipe, setRecipe } = useQuantData();
  const [save, setSave] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<CleanResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const key = JSON.stringify([dataset?.sha256, dataset?.options, recipe]);
  const [error, setError] = useRefusal(key);
  const start = useStartingSample("messy_survey");
  const stale = result !== null && resultKey !== key;
  const table = useLessonData();
  const lesson = useLesson({
    plan: CLEAN_LESSON,
    defaults: { recipe: "[]" },
    values: {
      recipe:
        dataset?.source.kind === "sample" && dataset.source.sample_id === "messy_survey"
          ? JSON.stringify(recipe)
          : "other data",
    },
    fill: async (v) => {
      await table.open("messy_survey");
      setRecipe(JSON.parse(v.recipe!) as RecipeStep[]);
    },
    result,
    stale,
  });

  // The survey as it came, to look at while choosing what to clean. It was read with the default
  // import settings, which an empty `options` stands for.
  const [untouched, setUntouched] = useState<ProfileResponse | null>(null);
  useEffect(() => {
    void startingRun("quant.dataset_profile").then(setUntouched);
  }, []);
  const before =
    dataset &&
    untouched?.dataset.sha256 === dataset.sha256 &&
    (Object.keys(dataset.options).length === 0 || sameSettings(dataset.options, untouched.options))
      ? untouched
      : null;

  async function apply() {
    if (!dataset) return;
    const id = ++latest.current;
    const requestKey = key;
    setStatus("running");
    setError(null);
    try {
      const response = await cleanDataset({
        source: await requestSource(dataset),
        options: dataset.options,
        recipe: { steps: recipe },
        save_experiment: save,
        ...lesson.unsaved,
      });
      if (id !== latest.current) return;
      setResult(response);
      setResultKey(requestKey);
    } catch (err) {
      if (id !== latest.current) return;
      setError(requestError(err));
    } finally {
      if (id === latest.current) setStatus("idle");
    }
  }

  const picker = <DatasetPicker testId="clean-dataset" doing="Cleaning" resultKey={resultKey} />;

  return (
    <section aria-label="Clean">
      <Bench
        lesson={lesson}
        run={result}
        stale={stale}
        tryThis={TRY_THIS.clean}
        empty="Add a step and press Apply recipe. What each step did appears here."
        action={
          dataset &&
          !start.waiting && (
            <button type="button" onClick={() => void apply()} disabled={status === "running"}>
              {status === "running" ? "Applying…" : "Apply recipe"}
            </button>
          )
        }
        error={error}
        controls={
          <>
            {!dataset || start.waiting ? (
              <NeedsData
                waiting={start.waiting}
                testId="clean-needs-profile"
                sample="messy_survey"
                title="Survey (deliberately messy)"
              >
                {picker}
              </NeedsData>
            ) : (
              <>
                {picker}
                <div className={lesson.asked ? "recipe asked" : "recipe"}>
                  <RecipeEditor steps={recipe} onChange={setRecipe} columns={dataset.columns} />
                </div>
                <SaveRun save={save} onChange={setSave} run={stale ? null : result} />
              </>
            )}
          </>
        }
      >
        {!result && before && (
          <div data-testid="clean-before">
            <h3>Before cleaning</h3>
            <QuantCharts result={before} />
            <p className="note">
              {before.missing_cells} cells are empty and {before.duplicates.duplicate_rows} row
              {before.duplicates.duplicate_rows === 1 ? " repeats" : "s repeat"} an earlier one. Add
              a step and press Apply recipe to see what it changes.
            </p>
          </div>
        )}
        {result && (
          <div className={stale ? "stale" : undefined} data-testid="clean-result">
            {stale && (
              <p className="note" role="status">
                The recipe or the dataset has changed since this result: apply it again.
              </p>
            )}
            <h3>What each step did</h3>
            {result.recipe_log.length === 0 ? (
              <p className="note">No steps: this is the file as profiled.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table" data-testid="recipe-log">
                  <thead>
                    <tr>
                      <th scope="col">Step</th>
                      <th scope="col">Operation</th>
                      <th scope="col">Rows before</th>
                      <th scope="col">Rows after</th>
                      <th scope="col">Cells changed</th>
                      <th scope="col">What it did</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.recipe_log.map((s) => (
                      <tr key={s.step}>
                        <td>{s.step}</td>
                        <td>{opLabel(s.op)}</td>
                        <td>{s.rows_before}</td>
                        <td>{s.rows_after}</td>
                        <td>{s.cells_changed}</td>
                        <td>{s.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p data-testid="clean-rows">
              {result.n_rows_in} rows read, {result.n_rows} kept.
            </p>
            <h3>The cleaned table</h3>
            <QuantCharts key={result.metadata.run_id} result={asProfile(result)} />
            <BenchDetails>
              <QuantSummary result={asProfile(result)} />
              <h3>Checks</h3>
              <QuantValidation result={asProfile(result)} />
              <p className="note">
                Recipe SHA-256: <code data-testid="recipe-sha256">{result.recipe_sha256}</code>
              </p>
            </BenchDetails>
          </div>
        )}
      </Bench>
    </section>
  );
}
