"use client";

import {
  type ReactNode,
  type RefObject,
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ApiError,
  type LoggedRun,
  type ParseOptions,
  type RecipeStep,
  type SampleId,
  profileDataset,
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
};

type QuantData = {
  dataset: ChosenDataset | null;
  setDataset: (d: ChosenDataset | null) => void;
  recipe: RecipeStep[];
  setRecipe: (r: RecipeStep[]) => void;
  /** The saved run last reopened, so its settings survive a visit to the dataset page. */
  reopened: LoggedRun | null;
  setReopened: (r: LoggedRun | null) => void;
  /** What the user has changed in that run's settings since it was opened, by setting. */
  editsRef: RefObject<ReopenedEdits | null>;
};

type ReopenedEdits = { runId: string; changed: Record<string, unknown> };

const NOOP: QuantData = {
  dataset: null,
  setDataset: () => {},
  recipe: [],
  setRecipe: () => {},
  reopened: null,
  setReopened: () => {},
  editsRef: { current: null },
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
  const editsRef = useRef<ReopenedEdits | null>(null);
  const value = useMemo(
    () => ({ dataset, setDataset, recipe, setRecipe, reopened, setReopened, editsRef }),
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

/** Measured data says so, and names who published it, wherever the dataset is named. */
const REAL: Partial<Record<SampleId, string>> = {
  mauna_loa_co2: "real data: CO₂ at Mauna Loa (NOAA)",
  brent_oil: "real data: Brent oil price (US EIA)",
};

export const isReal = (id: SampleId) => id in REAL;

/** What a page calls a built-in sample. */
export const sampleLabel = (id: SampleId) => REAL[id] ?? `sample: ${id.replaceAll("_", " ")}`;

/** Reads a built-in sample and makes it the chosen dataset's description. Nothing is saved. */
export async function loadSample(
  sample_id: SampleId,
  options: ParseOptions = {},
): Promise<ChosenDataset> {
  const source = { kind: "sample", sample_id } as const;
  const profile = await profileDataset({ source, options, save_experiment: false });
  return {
    label: sampleLabel(sample_id),
    sha256: profile.dataset.sha256,
    source,
    options,
    columns: profile.columns.map((c) => c.name),
  };
}

/** What to tell the user when a Quant request fails. */
export function requestError(err: unknown): string {
  return err instanceof ApiError || err instanceof FileReadError ? err.message : "Unexpected error";
}
