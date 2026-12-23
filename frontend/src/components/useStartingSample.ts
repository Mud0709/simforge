"use client";

import { useEffect, useState } from "react";

import type { SampleId } from "@/lib/api/client";
import { useQuantData } from "@/lib/quant/dataset";
import { opensSavedRun, startingSample } from "@/lib/starting/starting";

/**
 * Opens a data page on the built-in sample that suits it, so nobody meets a page asking for data
 * before it shows anything. A dataset someone chose, and a saved run being reopened, always come
 * first. `fill` puts the sample's columns in the page's form.
 */
export function useStartingSample(
  sample: SampleId,
  fill?: () => void,
): {
  /** Still finding out what to open on. */
  waiting: boolean;
  /** The form and the data are this page's starting ones, so its starting run belongs to them. */
  started: boolean;
} {
  const { dataset, setDataset, recipe, reopened } = useQuantData();
  const [state, setState] = useState<"waiting" | "started" | "no">("waiting");

  useEffect(() => {
    let current = true;
    const chosen = dataset !== null && !dataset.starting;
    const wanted = !chosen && recipe.length === 0 && reopened === null && !opensSavedRun();
    (wanted ? startingSample(sample) : Promise.resolve(null)).then((found) => {
      if (!current) return;
      if (found) {
        fill?.();
        setDataset({
          label: `sample: ${sample.replaceAll("_", " ")}`,
          source: { kind: "sample", sample_id: sample },
          options: {},
          starting: true,
          ...found,
        });
      }
      setState(found ? "started" : "no");
    });
    return () => {
      current = false;
    };
    // Decided once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { waiting: state === "waiting", started: state === "started" };
}
