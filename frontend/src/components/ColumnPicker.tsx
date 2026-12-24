"use client";

import { useQuantData } from "@/lib/quant/dataset";
import { columnsAfter } from "@/lib/quant/names";
import { Setting } from "./Setting";

/** The columns of the chosen data once its cleaning steps have run. */
export function useColumns(): string[] {
  const { dataset, recipe } = useQuantData();
  return columnsAfter(dataset?.columns ?? [], recipe);
}

/** One column, picked from those the data has. A name from elsewhere (a saved run) is kept. */
export function ColumnSelect({
  name = "",
  plain,
  letter,
  label,
  ariaLabel,
  columns,
  value,
  onChange,
  none = "Choose a column",
}: {
  /** What a lesson calls it, what it is in plain words, and its letter if it has one. */
  name?: string;
  plain?: string;
  letter?: string;
  label: string;
  ariaLabel?: string;
  columns: readonly string[];
  value: string;
  onChange: (column: string) => void;
  /** What the empty choice says. */
  none?: string;
}) {
  const field = (
    <label className={plain ? undefined : "field"}>
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}>
        <option value="">{none}</option>
        {[...new Set([...columns, ...(value ? [value] : [])])]
          .filter((c) => c !== "")
          .map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
      </select>
    </label>
  );
  return plain ? (
    <Setting name={name} plain={plain} letter={letter}>
      {field}
    </Setting>
  ) : (
    field
  );
}

/** Several columns, ticked in a list; they are used in the order they were ticked. */
export function ColumnChecks({
  label,
  columns,
  value,
  onChange,
  note,
}: {
  label: string;
  columns: readonly string[];
  value: readonly string[];
  onChange: (columns: string[]) => void;
  note?: string;
}) {
  return (
    <fieldset className="column-checks">
      <legend>{label}</legend>
      <div>
        {[...new Set([...columns, ...value])]
          .filter((c) => c !== "")
          .map((c) => (
            <label key={c} className="checkbox">
              <input
                type="checkbox"
                checked={value.includes(c)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...value, c] : value.filter((v) => v !== c))
                }
              />
              {c}
            </label>
          ))}
      </div>
      {note && <p className="note">{note}</p>}
    </fieldset>
  );
}
