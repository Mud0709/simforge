"use client";

import type { SampleId } from "@/lib/api/client";
import { loadSample, useQuantData } from "@/lib/quant/dataset";

/** The columns a lesson works on, and the season a page fills in by itself, for each sample. */
const COLUMNS: Partial<Record<SampleId, { value: string; date: string; period?: string }>> = {
  random_walk_prices: { value: "price", date: "date" },
  momentum_prices: { value: "price", date: "date" },
  mean_reverting_prices: { value: "price", date: "date" },
  ar1_series: { value: "value", date: "date" },
  monthly_season: { value: "value", date: "month", period: "12" },
  mauna_loa_co2: { value: "co2_ppm", date: "month", period: "12" },
  brent_oil: { value: "price", date: "month" },
};

/**
 * The table of data as a setting of a lesson. A step always works on a built-in sample as it came,
 * so the numbers it speaks of are the ones on screen; the reader's own file stays in the list.
 */
export function useLessonData() {
  const { dataset, recipe, setRecipe, switchTo } = useQuantData();
  const sample = dataset?.source.kind === "sample" ? dataset.source.sample_id : null;
  const untouched = recipe.length === 0;
  return {
    /** What the setting `data` holds now. */
    data: sample && untouched ? sample : `${sample ?? "own"}, cleaned`,
    period: (sample && COLUMNS[sample]?.period) || "",
    /** Opens a sample and says which columns to use. */
    open: async (id: SampleId) => {
      if (sample !== id || Object.keys(dataset!.options).length > 0) switchTo(await loadSample(id));
      setRecipe([]);
      return COLUMNS[id] ?? { value: "", date: "" };
    },
  };
}
