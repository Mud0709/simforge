"use client";

import { useEffect, type Dispatch, type SetStateAction } from "react";

import type { ModelId, ResponseOf } from "@/lib/api/models";
import { opensSavedRun, startingRun } from "@/lib/starting/starting";

/**
 * Opens a page on its starting run (`lib/starting/starting.ts`), so there is something to look
 * at, and something to compare the first run with, before anyone presses Run. `key` is the
 * page's own string for its default settings: the one from the render that turned this on, so a page
 * that turns it on later than its first render must build it from the defaults, not from the form. A run the
 * visitor makes first always wins, and a page opened on a saved run waits for that one.
 */
export function useStartingRun<K extends ModelId>(
  modelId: K,
  key: string,
  setResult: Dispatch<SetStateAction<ResponseOf[K] | null>>,
  setResultKey?: Dispatch<SetStateAction<string | null>>,
  /** False while the page isn't on its defaults, such as a Quant page with someone's own file. */
  enabled = true,
) {
  useEffect(() => {
    if (!enabled || opensSavedRun()) return;
    let current = true;
    void startingRun(modelId).then((run) => {
      if (!current || !run) return;
      setResult((shown) => shown ?? run);
      setResultKey?.((shown) => shown ?? key);
    });
    return () => {
      current = false;
    };
    // The defaults are the settings of the render that turned this on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
}
