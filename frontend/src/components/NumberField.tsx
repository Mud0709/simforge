"use client";

import type { NumericFieldSpec } from "@/lib/fields";
import { sliderRange } from "@/lib/workspace/slider";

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
  const range = sliderRange(field);
  const typed = Number(value);
  const slid = range
    ? value.trim() !== "" && Number.isFinite(typed)
      ? Math.min(range.max, Math.max(range.min, typed))
      : range.min
    : 0;
  return (
    <div className={value.length > 9 ? "field number long" : "field number"}>
      <label htmlFor={id}>
        {field.label} {field.unit && <span className="unit">({field.unit})</span>}
      </label>
      <input
        id={id}
        name={field.name}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        // Wide enough for the number in it, such as a planet's mass.
        style={{ width: `calc(${Math.min(24, Math.max(6, value.length + 1))}ch + 14px)` }}
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        title={field.description}
        onChange={(e) => onChange(e.target.value)}
      />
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
          onChange={(e) => onChange(e.target.value)}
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
          {error}
        </p>
      )}
    </div>
  );
}
