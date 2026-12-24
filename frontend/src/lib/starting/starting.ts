/**
 * The starting run: what each page shows before anyone presses Run. It is a real run of the
 * page's own default settings, computed once by `scripts/starting-runs.mjs` and served as a
 * file, so opening a page costs the server nothing and adds nothing to Experiments.
 * `backend/tests/api/test_starting_runs.py` recomputes every file.
 */
import { keptRun } from "@/lib/runs/keptRun";
import type { SampleId } from "@/lib/api/client";
import { isModelResponse, type ModelId, type ResponseOf } from "@/lib/api/models";

/** The run id of every starting run: it is in no log, so it has no id of its own. */
export const STARTING_ID = "starting-run";

export const isStartingRun = (r: { metadata: { run_id: string } } | null | undefined) =>
  r?.metadata.run_id === STARTING_ID;

async function read(name: string): Promise<unknown> {
  const ask = async (): Promise<unknown> => {
    const res = await fetch(`/starting/${name}.json`);
    if (!res.ok) throw new Error(`No starting file ${name}`);
    return res.json();
  };
  return ask().catch(ask); // the connection may have dropped, so it gets one more try
}

/** The starting run of a model's page, or null: the page then opens empty, as it always could. */
export async function startingRun<K extends ModelId>(modelId: K): Promise<ResponseOf[K] | null> {
  try {
    const { response } = (await read(modelId)) as {
      response: Parameters<typeof isModelResponse>[0];
    };
    return isModelResponse(response, modelId) ? response : null;
  } catch {
    return null;
  }
}

/** What a data page needs to know about a built-in sample before it can use it. */
export type StartingSample = { sha256: string; columns: string[] };

export async function startingSample(id: SampleId): Promise<StartingSample | null> {
  try {
    return ((await read("samples")) as Partial<Record<SampleId, StartingSample>>)[id] ?? null;
  } catch {
    return null;
  }
}

/** Whether the address asks for a saved run, or a reload brings one back: that run's settings come first, not the defaults. */
export const opensSavedRun = () =>
  new URLSearchParams(window.location.search).has("run") || keptRun() !== null;
