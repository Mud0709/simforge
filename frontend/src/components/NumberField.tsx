"use client";

import { useContext, useState } from "react";

import type { NumericFieldSpec } from "@/lib/fields";
import { formatSig } from "@/lib/format";
import { type Unit, type Units, inUnit, readable, toSi, unitFor } from "@/lib/units";
import { sliderAt, sliderRange } from "@/lib/workspace/slider";
import { Letter } from "./Letter";
import { Maths } from "./Maths";
import { Asked } from "./asked";

export function NumberField({
  field,
  value,
  error,
  onChange,
  idPrefix = "",
}: {
  field: NumericFieldSpec;
  value: string;
  error: string | null;
  onChange: (v: string) => void;
  /** Keeps ids unique when two forms with a field of the same name share a page. */
  idPrefix?: string;
}) {
  const id = `field-${idPrefix}${field.name}`;
  const wanted = useContext(Asked);
  const asked = wanted !== null && [field.name, idPrefix + field.name].includes(wanted);
  const shown = useShown(field, value, onChange);
  const range = sliderRange(field);
  const typed = Number(value);
  const slid = range
    ? value.trim() !== "" && Number.isFinite(typed)
      ? Math.min(range.max, Math.max(range.min, typed))
      : range.min
    : 0;
  return (
    <div
      className={
        (shown.text.length > 9 ? "field number long" : "field number") +
        (field.plain ? " explained" : "") +
        (field.letter ? " lettered" : "") +
        (asked ? " asked" : "")
      }
    >
      {field.letter && (
        <Letter big tone={field.tone}>
          {field.letter}
        </Letter>
      )}
      <label htmlFor={id}>
        {field.letter && field.label.endsWith(` ${field.letter}`) ? (
          <>
            {field.label.slice(0, -field.letter.length)}
            <span className="sr-only">{field.letter}</span>
          </>
        ) : (
          <Maths text={field.label} />
        )}{" "}
        {!field.units && field.unit && <span className="unit">({field.unit})</span>}
      </label>
      <input
        id={id}
        name={field.name}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={shown.text}
        // Wide enough for the number in it, such as a planet's mass.
        style={{ width: `calc(${Math.min(24, Math.max(6, shown.text.length + 1))}ch + 14px)` }}
        aria-invalid={error !== null}
        aria-describedby={
          [shown.unit && `${id}-unit`, field.plain && `${id}-plain`, error && `${id}-error`]
            .filter(Boolean)
            .join(" ") || undefined
        }
        title={field.description}
        onChange={(e) => shown.type(e.target.value)}
      />
      {shown.unit && (
        <span className="sr-only" id={`${id}-unit`}>
          {shown.unit.label}
        </span>
      )}
      {field.units && (
        <select
          className="unit-choice"
          aria-label={`Unit: ${field.label}`}
          value={shown.unit!.label}
          // Only the way the setting is shown changes, not the setting.
          onChange={(e) => shown.choose(field.units!.find((u) => u.label === e.target.value)!)}
        >
          {field.units.map((u) => (
            <option key={u.label}>{u.label}</option>
          ))}
        </select>
      )}
      {field.plain && (
        <p className="plain" id={`${id}-plain`}>
          {field.plain}
        </p>
      )}
      {range && (
        <input
          type="range"
          // The box is the labelled control; the slider is a second way to set the same value.
          data-setting={field.name}
          aria-label={`Slider: ${field.label}`}
          min={range.min}
          max={range.max}
          step={range.step}
          value={slid}
          style={sliderAt(slid, range.min, range.max)}
          aria-valuetext={shown.unit ? `${shown.text} ${shown.unit.label}` : undefined}
          onChange={(e) => shown.slide(e.target.value)}
        />
      )}
      {field.choices && (
        <div className="choices" role="group" aria-label={`Common values: ${field.label}`}>
          {field.choices.map((c) => (
            <button
              key={c.label}
              type="button"
              aria-pressed={typed === c.value}
              onClick={() => onChange(String(c.value))}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {field.units ? limitIn(error, field.units) : error}
        </p>
      )}
    </div>
  );
}

/**
 * What the box shows. Most fields show the form's own text. A field with `units` shows it in one
 * of them, rounded to 6 figures, while the form keeps the exact SI value until someone types. A
 * value that comes from outside the box (a preset, a reopened run) picks its unit by its size; one
 * that is typed or slid keeps the unit on screen.
 */
function useShown(field: NumericFieldSpec, value: string, onChange: (v: string) => void) {
  const [last, setLast] = useState<{ si: string; unit: Unit; text: string } | null>(null);
  if (!field.units)
    return { text: value, unit: null, type: onChange, slide: onChange, choose: () => {} };
  const say = (si: string, unit: Unit) => {
    const v = Number(si);
    return si.trim() === "" || !Number.isFinite(v) ? si : formatSig(inUnit(v, unit));
  };
  const mine = last?.si === value ? last : null;
  const unit = mine?.unit ?? unitFor(field.units, Number(value) || 0);
  const set = (si: string, text: string) => {
    setLast({ si, unit, text });
    onChange(si);
  };
  return {
    text: mine?.text ?? say(value, unit),
    unit,
    type: (text: string) => set(toSi(text, unit), text),
    slide: (si: string) => set(si, say(si, unit)),
    choose: (next: Unit) => setLast({ si: value, unit: next, text: say(value, next) }),
  };
}

/** To 6 figures, on the side the limit allows, so the number in the message is accepted. */
function inward(limit: number, way: 1 | -1): number {
  const near = Number(limit.toPrecision(6));
  if (near === 0 || (near - limit) * way >= 0) return near;
  return Number((near + way * 10 ** (Math.floor(Math.log10(Math.abs(near))) - 5)).toPrecision(6));
}

/** "Must be ≤ 1e+31" said in the unit that limit reads best in: "Must be ≤ 5.02914 Sun masses". */
const limitIn = (error: string, units: Units) =>
  error.replace(/^(Must be [≥≤<>] )(\S+)$/, (_, start: string, limit: string) => {
    const { value, unit } = readable(units, Number(limit));
    return `${start}${formatSig(inward(value, /[≥>]/.test(start) ? 1 : -1))} ${unit}`;
  });
