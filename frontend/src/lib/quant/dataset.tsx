"use client";

import { type ReactNode, createContext, useContext, useMemo, useState } from "react";

import type { ParseOptions, RecipeStep, SampleId } from "@/lib/api/client";
import { fileToBase64 } from "./upload";

/** The dataset last profiled on /quant/datasets, kept in browser memory only (decision 13). */
export type ChosenDataset = {
  /** What the page shows, e.g. "sample: messy_survey" or the file's name. */
  label: string;
  source: { kind: "sample"; sample_id: SampleId } | { kind: "upload"; file: File };
  options: ParseOptions;
  /** Column names of the profiled file, offered as suggestions in the recipe editor. */
  columns: string[];
};

type QuantData = {
  dataset: ChosenDataset | null;
  setDataset: (d: ChosenDataset | null) => void;
  recipe: RecipeStep[];
  setRecipe: (r: RecipeStep[]) => void;
};

const NOOP: QuantData = { dataset: null, setDataset: () => {}, recipe: [], setRecipe: () => {} };
const QuantDataContext = createContext<QuantData>(NOOP);

/**
 * Holds the chosen file, its options and the cleaning recipe for every Quant page, in memory
 * only: nothing is written to storage, and a reload forgets it (roadmap 5.1, plan D11).
 */
export function QuantDataProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<ChosenDataset | null>(null);
  const [recipe, setRecipe] = useState<RecipeStep[]>([]);
  const value = useMemo(() => ({ dataset, setDataset, recipe, setRecipe }), [dataset, recipe]);
  return <QuantDataContext.Provider value={value}>{children}</QuantDataContext.Provider>;
}

export function useQuantData(): QuantData {
  return useContext(QuantDataContext);
}

/** The request's `source` for a chosen dataset (reads an uploaded file's bytes). */
export async function requestSource(
  d: ChosenDataset,
): Promise<{ kind: "sample"; sample_id: SampleId } | { kind: "upload"; content_base64: string }> {
  if (d.source.kind === "sample") return d.source;
  return { kind: "upload", content_base64: await fileToBase64(d.source.file) };
}
