"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { type CleanResponse, type ProfileResponse, cleanDataset } from "@/lib/api/client";
import { requestError, requestSource, useQuantData } from "@/lib/quant/dataset";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Bench, BenchDetails } from "./Bench";
import { QuantSummary, QuantValidation } from "./QuantResults";
import { RecipeEditor } from "./RecipeEditor";
import { WhatHappened } from "./WhatHappened";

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
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CleanResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const latest = useRef(0);

  const key = JSON.stringify([dataset?.sha256, dataset?.options, recipe]);
  const stale = result !== null && resultKey !== key;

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

  return (
    <section aria-label="Clean">
      <Bench
        answer={result && !stale && <WhatHappened current={result} />}
        tryThis={TRY_THIS.clean}
        empty="Add a step and press Apply recipe. What each step did appears here."
        controls={
          <>
            {!dataset ? (
              <p className="note" data-testid="clean-needs-profile">
                Choose a file or a sample on the <Link href="/quant/datasets">dataset page</Link>{" "}
                first.
              </p>
            ) : (
              <>
                <p>
                  Cleaning <strong data-testid="clean-dataset">{dataset.label}</strong>.
                </p>
                <RecipeEditor steps={recipe} onChange={setRecipe} columns={dataset.columns} />
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={save}
                    onChange={(e) => setSave(e.target.checked)}
                  />
                  Save to the experiment log (only the file&apos;s and the recipe&apos;s SHA-256,
                  never the recipe or any rows)
                </label>
                <button type="button" onClick={() => void apply()} disabled={status === "running"}>
                  {status === "running" ? "Applying…" : "Apply recipe"}
                </button>
              </>
            )}
            {error && (
              <p className="api-error" role="alert">
                {error}
              </p>
            )}
          </>
        }
      >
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
                        <td>{s.op}</td>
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
            <QuantSummary result={asProfile(result)} />
            <BenchDetails>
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
