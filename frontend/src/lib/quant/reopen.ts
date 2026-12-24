import type { LoggedRun, ParseOptions, RecipeStep } from "@/lib/api/client";
import type { ChosenDataset } from "./dataset";

type StoredTable = {
  dataset?: { sha256: string };
  options?: ParseOptions;
  recipe?: { steps: number };
};

/** What the server reads as missing when nothing else is asked for. */
export const DEFAULT_MARKERS = ["NA", "N/A", "NaN", "None", "null"];

/** The import settings in one canonical text: marker order and repeats do not matter. */
export function settings(o: ParseOptions | undefined): string {
  const types = (o?.column_types ?? []).map((t) => [t.column, t.type] as const);
  return JSON.stringify([
    o?.delimiter ?? "comma",
    [...new Set(o?.missing_markers ?? DEFAULT_MARKERS)].sort(),
    types.sort((a, b) => a[0] - b[0]),
  ]);
}

/** Whether a dataset is the very file a saved run used. */
export const sameFile = (run: LoggedRun, d: ChosenDataset) =>
  (run.inputs as unknown as StoredTable).dataset?.sha256 === d.sha256;

/** Whether it is that file, read the same way and with no cleaning on either side. */
export function usedBy(run: LoggedRun, d: ChosenDataset, recipe: RecipeStep[]): boolean {
  const stored = run.inputs as unknown as StoredTable;
  return (
    sameFile(run, d) &&
    settings(d.options) === settings(stored.options) &&
    !stored.recipe?.steps &&
    recipe.length === 0
  );
}

/** Whether two sets of import settings read a file the same way. */
export const sameSettings = (a: ParseOptions, b: ParseOptions) => settings(a) === settings(b);

function describe(o: ParseOptions | undefined): string {
  const markers = o?.missing_markers ?? DEFAULT_MARKERS;
  const types = (o?.column_types ?? []).map((t) => `column ${t.column + 1} as ${t.type}`);
  return (
    `delimiter ${o?.delimiter ?? "comma"}, missing-value markers ` +
    `${markers.length > 0 ? markers.join(", ") : "none"}` +
    (types.length > 0 ? `, ${types.join(", ")}` : "")
  );
}

/**
 * What a reopened run says about its columns. A run stores the file's SHA-256, the import
 * settings and column positions, never names. When the chosen file is that same file, read the
 * same way and with no cleaning steps on either side, the positions choose its columns exactly, so
 * they are filled in. Otherwise the note says what still differs from the saved run.
 */
export function reopenedColumns(
  run: LoggedRun,
  dataset: ChosenDataset | null,
  recipe: RecipeStep[],
  positions: [label: string, position: number | null][],
): { name: (position: number | null) => string; note: string } {
  const stored = run.inputs as unknown as StoredTable;
  const steps = stored.recipe?.steps ?? 0;
  const todo: string[] = [];
  if (dataset === null || dataset.sha256 !== stored.dataset?.sha256) {
    const summary = run.summary as { source?: string; sample_id?: string | null };
    const file =
      summary.source === "sample" && summary.sample_id
        ? `the sample "${summary.sample_id.replaceAll("_", " ")}"`
        : "the same file";
    todo.push(`choose ${file}`);
  }
  if (dataset === null || settings(dataset.options) !== settings(stored.options))
    todo.push(`profile it with the saved settings (${describe(stored.options)})`);
  if (steps > 0) todo.push(`use the same ${steps}-step cleaning recipe`);
  else if (recipe.length > 0) todo.push("remove the cleaning steps (this run had none)");
  if (dataset !== null && todo.length === 0) {
    return {
      name: (p) => (p === null ? "" : (dataset.columns[p] ?? "")),
      note:
        dataset.source.kind === "sample"
          ? "The sample it used is loaded, and its columns are filled in."
          : "The chosen file is the one it used, so its columns are filled in.",
    };
  }
  const used = positions
    .filter((entry): entry is [string, number] => entry[1] !== null)
    .map(([label, p]) => `${label} ${p + 1}`)
    .join(", ");
  return {
    name: () => "",
    note:
      `The file and column names are not stored, only positions (${used}). To repeat this run: ` +
      `${[...todo, "choose its columns"].join("; ")}.`,
  };
}
