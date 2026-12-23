import type { RecipeStep } from "@/lib/api/client";

/**
 * The column names a cleaning recipe leaves, worked out from its steps so that a page can list
 * them before anything has run. A step still being filled in changes nothing.
 */
export function columnsAfter(columns: readonly string[], steps: readonly RecipeStep[]): string[] {
  return steps.reduce<string[]>(
    (names, s) => {
      if (s.op === "rename_column" && s.to.trim())
        return names.map((n) => (n === s.column ? s.to.trim() : n));
      if (s.op === "drop_columns") return names.filter((n) => !s.columns.includes(n));
      if (s.op === "select_columns" && s.columns.length > 0)
        return s.columns.filter((c) => names.includes(c));
      return names;
    },
    [...columns],
  );
}
