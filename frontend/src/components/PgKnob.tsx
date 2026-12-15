"use client";

import { formatSig } from "@/lib/format";

/** A labelled slider in the playground style; `tone` picks the colour (pg-k, pg-m, pg-b). */
export function PgKnob({
  id,
  label,
  unit,
  value,
  min,
  max,
  step,
  help,
  tone,
  onChange,
  onCommit,
}: {
  id: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  help: string;
  tone: "k" | "m" | "b";
  onChange: (v: number) => void;
  onCommit: (v: number) => void;
}) {
  return (
    <div className={`pg-knob pg-${tone}`}>
      <label htmlFor={id}>
        {label}{" "}
        <span>
          {formatSig(value, 3)} {unit}
        </span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={(e) => onCommit(Number((e.target as HTMLInputElement).value))}
        onKeyUp={(e) => onCommit(Number((e.target as HTMLInputElement).value))}
      />
      <p>{help}</p>
    </div>
  );
}
