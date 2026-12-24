"use client";

import { useState } from "react";
import { flushSync } from "react-dom";

import type { ColumnType, RecipeOp, RecipeStep } from "@/lib/api/client";
import { columnsAfter } from "@/lib/quant/names";
import { removeRow } from "@/lib/workspace/keepFocus";
import { ColumnChecks, ColumnSelect } from "./ColumnPicker";

type FieldKind = "column" | "columns" | "values" | "text" | "optional" | "type" | "bool";
type FieldSpec = { key: string; label: string; kind: FieldKind };
type OpSpec = { op: RecipeOp; label: string; help: string; fields: FieldSpec[] };

/** The 5.1 operations, their fields and a one-line explanation each (plan D1). */
export const OPS: OpSpec[] = [
  {
    op: "select_columns",
    label: "Keep columns",
    help: "Keeps only these columns, in the order you tick them.",
    fields: [{ key: "columns", label: "Columns", kind: "columns" }],
  },
  {
    op: "drop_columns",
    label: "Drop columns",
    help: "Removes these columns.",
    fields: [{ key: "columns", label: "Columns", kind: "columns" }],
  },
  {
    op: "rename_column",
    label: "Rename a column",
    help: "Changes the header only; later steps use the new name.",
    fields: [
      { key: "column", label: "Column", kind: "column" },
      { key: "to", label: "New name", kind: "text" },
    ],
  },
  {
    op: "set_type",
    label: "Set a column's type",
    help: "Values that do not fit become invalid; nothing is converted.",
    fields: [
      { key: "column", label: "Column", kind: "column" },
      { key: "type", label: "Type", kind: "type" },
    ],
  },
  {
    op: "drop_missing",
    label: "Drop rows with missing values",
    help: "Drops rows missing (or invalid) in any listed column; none listed means every column.",
    fields: [
      { key: "columns", label: "Columns (none ticked means all)", kind: "columns" },
      { key: "include_invalid", label: "Also drop invalid values", kind: "bool" },
    ],
  },
  {
    op: "fill_missing",
    label: "Fill missing values with a constant",
    help: "A filled value is not a measurement: it changes counts, the mean and every spread.",
    fields: [
      { key: "column", label: "Column", kind: "column" },
      { key: "value", label: "Value", kind: "text" },
    ],
  },
  {
    op: "forward_fill",
    label: "Carry the last value forward",
    help: "Only straight after an ascending sort by a date column: adds zero changes to a series.",
    fields: [{ key: "column", label: "Column", kind: "column" }],
  },
  {
    op: "filter_range",
    label: "Keep rows in a range",
    help: "Inclusive; a date without a time covers the whole day. Missing values are dropped.",
    fields: [
      { key: "column", label: "Column", kind: "column" },
      { key: "min", label: "Minimum (optional)", kind: "optional" },
      { key: "max", label: "Maximum (optional)", kind: "optional" },
    ],
  },
  {
    op: "filter_categories",
    label: "Keep or drop categories",
    help: "Exact text after trimming spaces.",
    fields: [
      { key: "column", label: "Column", kind: "column" },
      { key: "values", label: "Values (one per line)", kind: "values" },
      { key: "keep", label: "Keep these (untick to drop them)", kind: "bool" },
    ],
  },
  {
    op: "drop_duplicates",
    label: "Drop duplicate rows",
    help: "Rows identical, character for character, to an earlier row; the first is kept.",
    fields: [],
  },
  {
    op: "sort",
    label: "Sort rows",
    help: "Stable; missing and invalid values go last.",
    fields: [
      { key: "column", label: "Column", kind: "column" },
      { key: "descending", label: "Descending", kind: "bool" },
    ],
  },
];

const SPEC = Object.fromEntries(OPS.map((o) => [o.op, o])) as Record<RecipeOp, OpSpec>;
/** An operation as the page names it. */
export const opLabel = (op: string) => SPEC[op as RecipeOp]?.label ?? op.replaceAll("_", " ");
const TYPES: ColumnType[] = ["numeric", "date", "categorical"];

/** A new step with every field at its default. */
export function newStep(op: RecipeOp): RecipeStep {
  const step: Record<string, unknown> = { op };
  for (const f of SPEC[op].fields) {
    if (f.kind === "columns" || f.kind === "values") step[f.key] = [];
    else if (f.kind === "bool") step[f.key] = f.key !== "descending";
    else if (f.kind === "type") step[f.key] = "numeric";
    else if (f.kind === "optional") step[f.key] = null;
    else step[f.key] = "";
  }
  return step as RecipeStep;
}

/** Reads a pasted recipe: `{"steps": [...]}` or a bare list. The server validates it fully. */
export function parseRecipeJson(text: string): RecipeStep[] {
  const parsed: unknown = JSON.parse(text);
  const steps = Array.isArray(parsed) ? parsed : (parsed as { steps?: unknown } | null)?.steps;
  if (!Array.isArray(steps)) throw new Error('Expected {"steps": [...]}.');
  steps.forEach((s, i) => {
    const op = (s as { op?: unknown } | null)?.op;
    if (typeof op !== "string" || !Object.hasOwn(SPEC, op)) {
      throw new Error(`Unknown step ${JSON.stringify(op)}.`);
    }
    // The form draws these fields as text, so another type would break the page.
    for (const f of SPEC[op as RecipeOp].fields) {
      const v = (s as Record<string, unknown>)[f.key];
      if (v === undefined || v === null || f.kind === "bool") continue;
      const list = f.kind === "columns" || f.kind === "values";
      if (
        list ? !(Array.isArray(v) && v.every((x) => typeof x === "string")) : typeof v !== "string"
      ) {
        throw new Error(
          `Step ${i + 1} (${op}): "${f.key}" must be ${list ? "a list of texts" : "a text"}.`,
        );
      }
    }
  });
  return steps as RecipeStep[];
}

const splitLines = (text: string) =>
  text
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x !== "");

/** One value per line. Keeps the typed text (blank lines included) while editing. */
function ListField(props: {
  label: string;
  ariaLabel: string;
  value: string[];
  onChange: (list: string[]) => void;
}) {
  const value = JSON.stringify(props.value);
  const [text, setText] = useState(props.value.join("\n"));
  const [seen, setSeen] = useState(value);
  // A change from outside (a pasted recipe, a moved step) replaces the draft. Compared with the
  // value last seen, not with the draft: names with outer spaces never equal their trimmed
  // lines, which would set the text again on every render.
  if (seen !== value) {
    setSeen(value);
    if (JSON.stringify(splitLines(text)) !== value) setText(props.value.join("\n"));
  }
  return (
    <label className="field">
      <span>{props.label}</span>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          props.onChange(splitLines(e.target.value));
        }}
        aria-label={props.ariaLabel}
      />
    </label>
  );
}

type Props = {
  steps: RecipeStep[];
  onChange: (steps: RecipeStep[]) => void;
  /** Column names of the profiled file; each step picks from what the steps before it leave. */
  columns: string[];
};

export function RecipeEditor({ steps, onChange, columns }: Props) {
  const [adding, setAdding] = useState<RecipeOp>("drop_duplicates");
  const [json, setJson] = useState<string | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(null);

  function update(i: number, key: string, value: unknown) {
    onChange(steps.map((s, j) => (j === i ? ({ ...s, [key]: value } as RecipeStep) : s)));
  }
  /** The focus follows the step; at an end, where its button is off, it takes the other one. */
  function move(i: number, by: -1 | 1, button: HTMLElement) {
    const list = button.closest("ol");
    const next = [...steps];
    const [moved] = next.splice(i, 1);
    if (moved) next.splice(i + by, 0, moved);
    flushSync(() => onChange(next));
    const [up, down] = list?.children[i + by]?.querySelectorAll("button") ?? [];
    const [same, other] = by === -1 ? [up, down] : [down, up];
    (same?.disabled ? other : same)?.focus();
  }

  return (
    <div className="recipe-editor">
      {steps.length === 0 ? (
        <p className="note">No steps yet: the cleaned table is the file as profiled.</p>
      ) : (
        <ol className="recipe-steps">
          {steps.map((step, i) => {
            const spec = SPEC[step.op];
            const values = step as unknown as Record<string, unknown>;
            const available = columnsAfter(columns, steps.slice(0, i));
            return (
              <li key={i} aria-label={`Step ${i + 1}: ${spec.label}`}>
                <div className="recipe-step-head">
                  <strong>
                    {i + 1}. {spec.label}
                  </strong>
                  <span className="recipe-step-actions">
                    <button
                      type="button"
                      className="secondary"
                      onClick={(e) => move(i, -1, e.currentTarget)}
                      disabled={i === 0}
                      aria-label={`Move step ${i + 1} up`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={(e) => move(i, 1, e.currentTarget)}
                      disabled={i === steps.length - 1}
                      aria-label={`Move step ${i + 1} down`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={(e) =>
                        removeRow(e.currentTarget, () => onChange(steps.filter((_, j) => j !== i)))
                      }
                      aria-label={`Remove step ${i + 1}`}
                    >
                      Remove
                    </button>
                  </span>
                </div>
                <p className="hint">{spec.help}</p>
                {spec.fields.map((f) => {
                  const label = `${f.label} (step ${i + 1})`;
                  const v = values[f.key];
                  if (f.kind === "bool") {
                    return (
                      <label key={f.key} className="checkbox">
                        <input
                          type="checkbox"
                          checked={Boolean(v)}
                          onChange={(e) => update(i, f.key, e.target.checked)}
                          aria-label={label}
                        />
                        {f.label}
                      </label>
                    );
                  }
                  if (f.kind === "type") {
                    return (
                      <label key={f.key} className="field">
                        <span>{f.label}</span>
                        <select
                          value={String(v)}
                          onChange={(e) => update(i, f.key, e.target.value)}
                          aria-label={label}
                        >
                          {TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  }
                  if (f.kind === "columns") {
                    return (
                      <ColumnChecks
                        key={f.key}
                        label={label}
                        columns={available}
                        value={(v as string[] | undefined) ?? []}
                        onChange={(list) => update(i, f.key, list)}
                      />
                    );
                  }
                  if (f.kind === "column") {
                    return (
                      <ColumnSelect
                        key={f.key}
                        label={f.label}
                        ariaLabel={label}
                        columns={available}
                        value={(v as string | null) ?? ""}
                        onChange={(c) => update(i, f.key, c)}
                      />
                    );
                  }
                  if (f.kind === "values") {
                    return (
                      <ListField
                        key={f.key}
                        label={f.label}
                        ariaLabel={label}
                        value={(v as string[] | undefined) ?? []}
                        onChange={(list) => update(i, f.key, list)}
                      />
                    );
                  }
                  return (
                    <label key={f.key} className="field">
                      <span>{f.label}</span>
                      <input
                        type="text"
                        value={(v as string | null) ?? ""}
                        onChange={(e) =>
                          update(
                            i,
                            f.key,
                            f.kind === "optional" && e.target.value.trim() === ""
                              ? null
                              : e.target.value,
                          )
                        }
                        aria-label={label}
                      />
                    </label>
                  );
                })}
              </li>
            );
          })}
        </ol>
      )}
      <div className="recipe-add">
        <label className="field">
          <span>New step</span>
          <select
            value={adding}
            onChange={(e) => setAdding(e.target.value as RecipeOp)}
            aria-label="New step"
          >
            {OPS.map((o) => (
              <option key={o.op} value={o.op}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="secondary"
          onClick={() => onChange([...steps, newStep(adding)])}
          disabled={steps.length >= 30}
        >
          Add step
        </button>
      </div>
      <details
        onToggle={(e) => {
          if ((e.target as HTMLDetailsElement).open) {
            setJson(JSON.stringify({ steps }, null, 1));
            setJsonError(null);
          }
        }}
      >
        <summary>Recipe as JSON (copy it, or paste one to load)</summary>
        <textarea
          rows={8}
          value={json ?? ""}
          onChange={(e) => setJson(e.target.value)}
          aria-label="Recipe JSON"
        />
        <button
          type="button"
          className="secondary"
          onClick={() => {
            try {
              onChange(parseRecipeJson(json ?? ""));
              setJsonError(null);
            } catch (err) {
              setJsonError(err instanceof Error ? err.message : "Not valid JSON.");
            }
          }}
        >
          Load JSON
        </button>
        {jsonError && (
          <p className="api-error" role="alert">
            {jsonError}
          </p>
        )}
      </details>
    </div>
  );
}
