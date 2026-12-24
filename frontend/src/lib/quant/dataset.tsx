"use client";

import {
  type ReactNode,
  type RefObject,
  createContext,
  useCallback,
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
  type ProfileResponse,
  type SampleId,
  profileDataset,
} from "@/lib/api/client";
import { settings } from "./reopen";
import { FileReadError, fileToBase64 } from "./upload";

/** The dataset last profiled on /quant/datasets, kept in browser memory only (decision 13). */
export type ChosenDataset = {
  /** What the page shows, e.g. "sample: messy_survey" or the file's name. */
  label: string;
  /** SHA-256 of the file's bytes: tells two files of the same name apart. */
  sha256: string;
  source: { kind: "sample"; sample_id: SampleId } | { kind: "upload"; file: File };
  options: ParseOptions;
  /** Column names of the profiled file, listed wherever a column is picked. */
  columns: string[];
  /** Its columns of numbers with their smallest value, and its columns of dates. */
  numbers?: { name: string; min: number }[];
  dates?: string[];
  /** Opened by a page to have something to show; nobody chose it, so the next page may replace it. */
  starting?: boolean;
};

type QuantData = {
  dataset: ChosenDataset | null;
  setDataset: (d: ChosenDataset | null) => void;
  recipe: RecipeStep[];
  setRecipe: (r: RecipeStep[]) => void;
  /** The last file someone opened of their own, so they can go back to it after a sample. */
  own: ChosenDataset | null;
  /** What a dataset used since the page was loaded is called, by its SHA-256. */
  nameOf: (sha256: string) => string | undefined;
  /**
   * Changes the dataset and returns the cleaning steps now in force. Steps name one table's
   * columns, so they stay with their data: they are put aside here and come back with it.
   */
  switchTo: (d: ChosenDataset) => RecipeStep[];
  /** The saved run last reopened, so its settings survive a visit to the dataset page. */
  reopened: LoggedRun | null;
  setReopened: (r: LoggedRun | null) => void;
  /** What the user has changed in that run's settings since it was opened, by setting. */
  editsRef: RefObject<ReopenedEdits | null>;
};

type ReopenedEdits = { runId: string; changed: Record<string, unknown> };

/** One file read one way: what a cleaning recipe belongs to. */
const tableOf = (d: ChosenDataset) => `${d.sha256} ${settings(d.options)}`;

const NOOP: QuantData = {
  dataset: null,
  setDataset: () => {},
  recipe: [],
  setRecipe: () => {},
  own: null,
  nameOf: () => undefined,
  switchTo: () => [],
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
  const [dataset, holdDataset] = useState<ChosenDataset | null>(null);
  const [own, setOwn] = useState<ChosenDataset | null>(null);
  const [recipe, setRecipe] = useState<RecipeStep[]>([]);
  const namesRef = useRef(new Map<string, string>());
  const recipesRef = useRef(new Map<string, RecipeStep[]>());
  const [reopened, setReopened] = useState<LoggedRun | null>(null);
  const editsRef = useRef<ReopenedEdits | null>(null);
  // One function for good, so an effect that depends on it doesn't run again at every change.
  const setDataset = useCallback((d: ChosenDataset | null) => {
    holdDataset(d);
    if (d) namesRef.current.set(d.sha256, d.label);
    if (d?.source.kind === "upload") setOwn(d);
  }, []);
  const value = useMemo(() => {
    const switchTo = (d: ChosenDataset) => {
      if (dataset) recipesRef.current.set(tableOf(dataset), recipe);
      const steps = recipesRef.current.get(tableOf(d)) ?? [];
      setRecipe(steps);
      setDataset(d);
      return steps;
    };
    return {
      dataset,
      setDataset,
      recipe,
      setRecipe,
      own,
      nameOf: (sha256: string) => namesRef.current.get(sha256),
      switchTo,
      reopened,
      setReopened,
      editsRef,
    };
  }, [dataset, setDataset, recipe, own, reopened]);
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

/** Measured data says so, and names who published it, wherever the dataset is named. */
const REAL: Partial<Record<SampleId, string>> = {
  mauna_loa_co2: "real data: CO₂ at Mauna Loa (NOAA)",
  brent_oil: "real data: Brent oil price (US EIA)",
};

export const isReal = (id: SampleId) => id in REAL;

/** What a page calls a built-in sample. */
export const sampleLabel = (id: SampleId) => REAL[id] ?? `sample: ${id.replaceAll("_", " ")}`;

/** The built-in samples, titled as on the Datasets page. */
export const SAMPLE_TITLES: Record<SampleId, string> = {
  lab_measurements: "Lab measurements (clean)",
  messy_survey: "Survey (deliberately messy)",
  unequal_spread: "Line with unequal spread (synthetic)",
  random_walk_prices: "Random-walk prices (synthetic)",
  ar1_series: "AR(1) series (synthetic)",
  monthly_season: "Monthly series with a season (synthetic)",
  momentum_prices: "Prices with momentum (synthetic)",
  mean_reverting_prices: "Mean-reverting prices (synthetic)",
  mauna_loa_co2: "CO₂ in the air, Mauna Loa, 1959-2025 (real)",
  brent_oil: "Brent oil price, 1988-2025 (real)",
};

/** What a profile says about a dataset, kept as the chosen one. */
export function chosenFrom(
  profile: ProfileResponse,
  chosen: Pick<ChosenDataset, "label" | "source" | "options">,
): ChosenDataset {
  return {
    ...chosen,
    sha256: profile.dataset.sha256,
    columns: profile.columns.map((c) => c.name),
    numbers: profile.columns.flatMap((c) =>
      c.type === "numeric" && c.numeric ? [{ name: c.name, min: c.numeric.min }] : [],
    ),
    dates: profile.columns.flatMap((c) => (c.type === "date" ? [c.name] : [])),
  };
}

/** Reads a built-in sample and makes it the chosen dataset's description. Nothing is saved. */
export async function loadSample(
  sample_id: SampleId,
  options: ParseOptions = {},
): Promise<ChosenDataset> {
  const source = { kind: "sample", sample_id } as const;
  const profile = await profileDataset({ source, options, save_experiment: false });
  return chosenFrom(profile, { label: sampleLabel(sample_id), source, options });
}

/** What to tell the user when a Quant request fails. */
export function requestError(err: unknown): string {
  return err instanceof ApiError || err instanceof FileReadError ? err.message : "Unexpected error";
}
