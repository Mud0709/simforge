"use client";

import type { NumericFieldSpec } from "@/lib/fields";

export function NumberField({
  field,
  value,
  error,
  onChange,
  idPrefix = "",
  range,
}: {
  field: NumericFieldSpec;
  value: string;
  error: string | null;
  onChange: (v: string) => void;
  /** Keeps ids unique when two forms with a field of the same name share a page. */
  idPrefix?: string;
  /**
   * An optional slider beside the text box, for quick exploration over a teaching range (Phase
   * 7.2). The text box stays the source of truth: any valid value can still be typed, and a
   * value outside the slider's range just pins the slider to its end.
   */
  range?: { min: number; max: number; step: number };
}) {
  const id = `field-${idPrefix}${field.name}`;
  const num = Number(value);
  const sliderValue =
    range && value.trim() !== "" && Number.isFinite(num)
      ? Math.min(range.max, Math.max(range.min, num))
      : range?.min;
  return (
    <div className="field">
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
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        title={field.description}
        onChange={(e) => onChange(e.target.value)}
      />
      {range && (
        <input
          type="range"
          className="field-range"
          aria-label={`Slider for ${field.label.toLowerCase()}`}
          min={range.min}
          max={range.max}
          step={range.step}
          value={sliderValue}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
