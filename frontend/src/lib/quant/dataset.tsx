"use client";

import { type ReactNode, createContext, useContext, useMemo, useState } from "react";

import {
  ApiError,
  type LoggedRun,
  type ParseOptions,
  type RecipeStep,
  type SampleId,
} from "@/lib/api/client";
import { FileReadError, fileToBase64 } from "./upload";

/** The dataset last profiled on /quant/datasets, kept in browser memory only (decision 13). */
export type ChosenDataset = {
  /** What the page shows, e.g. "sample: messy_survey" or the file's name. */
  label: string;
  /** SHA-256 of the file's bytes: tells two files of the same name apart. */
  sha256: string;
  source: { kind: "sample"; sample_id: SampleId } | { kind: "upload"; file: File };
  options: ParseOptions;
  /** Column names of the profiled file, offered as suggestions in the recipe editor. */
  columns: string[];
  /** Opened by a page to have something to show; nobody chose it, so the next page may replace it. */
  starting?: boolean;
};

type QuantData = {
  dataset: ChosenDataset | null;
  setDataset: (d: ChosenDataset | null) => void;
  recipe: RecipeStep[];
  setRecipe: (r: RecipeStep[]) => void;
  /** The saved run last reopened, so its settings survive a visit to the dataset page. */
  reopened: LoggedRun | null;
  setReopened: (r: LoggedRun | null) => void;
};

const NOOP: QuantData = {
  dataset: null,
  setDataset: () => {},
  recipe: [],
  setRecipe: () => {},
  reopened: null,
  setReopened: () => {},
};
const QuantDataContext = createContext<QuantData>(NOOP);

/**
 * Holds the chosen file, its options and the cleaning recipe for every Quant page, in memory
 * only: nothing is written to storage, and a reload forgets it (roadmap 5.1, plan D11).
 */
export function QuantDataProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<ChosenDataset | null>(null);
  const [recipe, setRecipe] = useState<RecipeStep[]>([]);
  const [reopened, setReopened] = useState<LoggedRun | null>(null);
  const value = useMemo(
    () => ({ dataset, setDataset, recipe, setRecipe, reopened, setReopened }),
    [dataset, recipe, reopened],
  );
  return (
    <QuantDataContext.Provider value={value}>
      {children}
      {/* Suggested as you type in any box that takes a column's name. */}
      <datalist id="dataset-columns">
        {[...new Set(dataset?.columns)].map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </QuantDataContext.Provider>
  );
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

/** What to tell the user when a Quant request fails. */
export function requestError(err: unknown): string {
  return err instanceof ApiError || err instanceof FileReadError ? err.message : "Unexpected error";
}
