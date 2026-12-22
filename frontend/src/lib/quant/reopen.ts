import type { LoggedRun, RecipeStep } from "@/lib/api/client";
import type { ChosenDataset } from "./dataset";

type StoredTable = {
  dataset?: { sha256: string };
  options?: { delimiter?: string };
  recipe?: { steps: number };
};

/**
 * What a reopened run says about its columns. A run stores the file's SHA-256 and column
 * positions, never names. When the chosen file is that same file, read the same way and with no
 * cleaning steps on either side, the positions name its columns exactly, so they are filled in.
 */
export function reopenedColumns(
  run: LoggedRun,
  dataset: ChosenDataset | null,
  recipe: RecipeStep[],
  positions: [label: string, position: number | null][],
): { name: (position: number | null) => string; note: string } {
  const stored = run.inputs as unknown as StoredTable;
  const steps = stored.recipe?.steps ?? 0;
  const same =
    dataset !== null &&
    dataset.sha256 === stored.dataset?.sha256 &&
    (dataset.options.delimiter ?? "comma") === (stored.options?.delimiter ?? "comma");
  if (dataset !== null && same && steps === 0 && recipe.length === 0) {
    return {
      name: (p) => (p === null ? "" : (dataset.columns[p] ?? "")),
      note: "The chosen file is the one it used, so its columns are filled in.",
    };
  }
  const used = positions
    .filter((entry): entry is [string, number] => entry[1] !== null)
    .map(([label, p]) => `${label} ${p + 1}`)
    .join(", ");
  const summary = run.summary as { source?: string; sample_id?: string | null };
  const file =
    summary.source === "sample" && summary.sample_id
      ? `the sample "${summary.sample_id.replaceAll("_", " ")}"`
      : "the same file";
  return {
    name: () => "",
    note:
      `The file and column names are not stored, only positions (${used}): choose ${file} ` +
      `${steps > 0 ? `and the same ${steps}-step cleaning recipe ` : ""}and type its columns.`,
  };
}
