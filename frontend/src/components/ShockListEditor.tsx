"use client";

import { useContext, useRef } from "react";

import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { persistenceFor, shockFields } from "@/lib/economy/costPush";
import { removeRow } from "@/lib/workspace/keepFocus";
import { NumberField } from "./NumberField";
import { Setting } from "./Setting";
import { Asked } from "./asked";

/** A shock as typed: every number kept as text, sent as typed. */
export type ShockValues = { kind: string; size: string; start_period: string; persistence: string };

/**
 * The shock list shared by the multiplier and AD-AS pages (roadmap 3.2, D11). Controlled: the
 * page owns the list; the kinds, bounds, default shock and maximum count belong to the model.
 */
export function ShockListEditor({
  shocks,
  onChange,
  kinds,
  fields,
  defaultShock,
  maxShocks,
  showErrors,
}: {
  shocks: ShockValues[];
  onChange: (next: ShockValues[]) => void;
  kinds: readonly (readonly [string, string])[];
  fields: readonly NumericFieldSpec[];
  defaultShock: ShockValues;
  maxShocks: number;
  showErrors: boolean;
}) {
  /** By shock: a persistence that was too high for its new kind, and what it became. */
  const lowered = useRef(new Map<number, [string, string]>());
  /** What a lesson asks for in a shock, such as "shock1-size", without the shock. */
  const asked = useContext(Asked);
  const askedIn = (i: number) => {
    const row = `shock${i + 1}-`;
    return asked?.startsWith(row) ? asked.slice(row.length) : null;
  };
  const edit = (i: number, patch: Partial<ShockValues>) =>
    onChange(shocks.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <fieldset>
      <legend>Shocks</legend>
      {shocks.map((s, i) => (
        <fieldset key={i}>
          <legend>{`Shock ${i + 1}`}</legend>
          <Asked value={askedIn(i)}>
            <Setting name="kind" plain="What changes in the economy.">
              <label htmlFor={`field-shock${i}-kind`}>Kind</label>
              <select
                id={`field-shock${i}-kind`}
                value={s.kind}
                onChange={(e) => {
                  const kind = e.target.value;
                  const persistence = persistenceFor(kind, s.persistence);
                  if (persistence !== s.persistence)
                    lowered.current.set(i, [s.persistence, persistence]);
                  // Going back to another kind brings back the value that was too high for this one.
                  const [was, became] = lowered.current.get(i) ?? [];
                  const back =
                    kind !== "cost_push" && was !== undefined && s.persistence === became;
                  edit(i, { kind, persistence: back ? was : persistence });
                }}
              >
                {kinds.map(([id, text]) => (
                  <option key={id} value={id}>
                    {text}
                  </option>
                ))}
              </select>
            </Setting>
            {shockFields(fields, s.kind).map((f) => {
              const value = s[f.name as keyof ShockValues];
              return (
                <NumberField
                  key={f.name}
                  field={f}
                  idPrefix={`shock${i}-`}
                  value={value}
                  error={showErrors ? validateField(f, value) : null}
                  onChange={(v) => edit(i, { [f.name]: v })}
                />
              );
            })}
          </Asked>
          <button
            type="button"
            className="secondary"
            onClick={(e) =>
              removeRow(e.currentTarget, () => {
                lowered.current.clear();
                onChange(shocks.filter((_, j) => j !== i));
              })
            }
          >
            {`Remove shock ${i + 1}`}
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="secondary"
        disabled={shocks.length >= maxShocks}
        onClick={() => onChange([...shocks, defaultShock])}
      >
        Add shock
      </button>
      {shocks.length >= maxShocks && <p className="note">At most {maxShocks} shocks.</p>}
    </fieldset>
  );
}
