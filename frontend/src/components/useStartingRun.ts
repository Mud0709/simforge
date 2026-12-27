"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

import { ApiError, type ModelResponse, recomputeOutputs } from "@/lib/api/client";
import { isModelResponse, type ModelId, type ResponseOf } from "@/lib/api/models";
import { asSaved, resultOf, useOpenedRun } from "@/lib/runs/openedRun";
import { linkFilled } from "@/lib/share/setup";
import { opensSavedRun, startingRun } from "@/lib/starting/starting";

/**
 * Opens a page on its starting run (`lib/starting/starting.ts`), so there is something to look
 * at, and something to compare the first run with, before anyone presses Run. `key` is the
 * page's own string for its default settings: the one from the render that turned this on, so a page
 * that turns it on later than its first render must build it from the defaults, not from the form. A run the
 * visitor makes first always wins.
 *
 * A page opened on a saved run shows that run instead: the log keeps no curves, so its result is
 * worked out again from the stored inputs once the form holds them (`lib/runs/openedRun.ts`).
 */
export function useStartingRun<K extends ModelId>(
  modelId: K,
  key: string,
  setResult: Dispatch<SetStateAction<ResponseOf[K] | null>>,
  setResultKey?: Dispatch<SetStateAction<string | null>>,
  /** False while the page isn't on its defaults, such as a Quant page with someone's own file. */
  enabled = true,
) {
  // Some pages remount their form to fill it from a link. The starting run isn't of those settings,
  // so it gets a key that they never have and shows as out of date.
  const [filled] = useState(() => typeof window !== "undefined" && linkFilled());
  useEffect(() => {
    if (!enabled || opensSavedRun()) return;
    let current = true;
    void startingRun(modelId).then((run) => {
      if (!current || !run) return;
      setResult((shown) => shown ?? run);
      setResultKey?.((shown) => shown ?? (filled ? "defaults" : key));
    });
    return () => {
      current = false;
    };
    // The defaults are the settings of the render that turned this on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  const opened = useOpenedRun();
  const saved = opened && opened.result.status !== "needs-data" ? opened.run : undefined;
  useEffect(() => {
    if (!saved || saved.model_id !== modelId) return;
    let current = true;
    recomputeOutputs(saved.run_id)
      .then((out) => {
        const response: ModelResponse = asSaved(out);
        if (!current || !isModelResponse(response, modelId)) return;
        setResult((shown) => shown ?? response);
        setResultKey?.((shown) => shown ?? key);
        resultOf(saved, { status: "shown", identical: out.digest_match, response });
      })
      .catch((err: unknown) => {
        const message = err instanceof ApiError ? err.message : "Unexpected error";
        if (current) resultOf(saved, { status: "failed", message });
      });
    return () => {
      current = false;
    };
    // `key` is the one from the render in which the form first held the saved settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);
}
