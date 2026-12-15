"use client";

import { type KeyboardEvent, type PointerEvent, useEffect, useId, useRef, useState } from "react";

import { type NumericFieldSpec, validateField } from "@/lib/fields";

/**
 * How a live number moves when dragged or stepped with keys. This is the page's own range,
 * narrower than the contract's bounds (mass may be 1e-6 to 1e6 kg, which no one can drag
 * through). Typing still accepts any value the contract allows, kept exactly as typed.
 */
export type LiveRange =
  | { scale: "linear"; min: number; max: number; step: number }
  | { scale: "log"; min: number; max: number; stepsPerDecade: number };

/** Horizontal pixels of drag per step. */
export const PIXELS_PER_STEP = 4;
/** Keys commit this long after the last press, so holding an arrow sends one run. */
export const KEY_COMMIT_MS = 400;

function decimals(x: number): number {
  const s = String(x);
  return s.includes(".") ? s.length - s.indexOf(".") - 1 : 0;
}

/** The value `k` steps from `v`, snapped to the scale's grid and clamped to the page range. */
export function stepValue(range: LiveRange, v: number, k: number): number {
  if (range.scale === "linear") {
    const start = Number.isFinite(v) ? v : range.min;
    const snapped = Math.round(start / range.step) + k;
    const next = Number((snapped * range.step).toFixed(decimals(range.step)));
    return Math.min(range.max, Math.max(range.min, next));
  }
  const start = Number.isFinite(v) && v > 0 ? v : range.min;
  const idx = Math.round(Math.log10(start) * range.stepsPerDecade) + k;
  const next = Number((10 ** (idx / range.stepsPerDecade)).toPrecision(2));
  return Math.min(range.max, Math.max(range.min, next));
}

/** A stepped value as the text the form keeps (no float noise such as 0.30000000000000004). */
export function formatStepped(range: LiveRange, v: number): string {
  return range.scale === "linear" ? v.toFixed(decimals(range.step)) : String(v);
}

export function LiveNumber({
  field,
  value,
  range,
  unitWords,
  onChange,
  onCommit,
  idPrefix = "",
}: {
  field: NumericFieldSpec;
  /** The form's text for this field: the source of truth, shown as it is. */
  value: string;
  range: LiveRange;
  /** The unit spelled out for screen readers ("kilograms"); defaults to the unit symbol. */
  unitWords?: string;
  onChange: (v: string) => void;
  /** Called once when the reader lets go: pointer up, a typed value, or a pause after keys. */
  onCommit: (v: string) => void;
  idPrefix?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x0: number; v0: number; moved: boolean; last: string } | null>(null);
  const keyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The last value the keys produced, committed when they stop.
  const keyed = useRef(value);
  const spanRef = useRef<HTMLSpanElement>(null);
  const cancelled = useRef(false);
  // Focus returns to the number only when the box was closed with Enter or Escape; tabbing or
  // clicking away leaves focus where the reader put it.
  const refocus = useRef(false);
  const errorId = useId();
  const inputId = `live-${idPrefix}${field.name}`;

  // Focus goes back to the number when its box closes, so keyboard users keep their place.
  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      spanRef.current?.focus();
    }
  }, [editing]);

  useEffect(
    () => () => {
      if (keyTimer.current) clearTimeout(keyTimer.current);
    },
    [],
  );

  const numeric = Number(value);
  const shown = value.trim() === "" ? "?" : value;

  function openEditor() {
    cancelled.current = false;
    setDraft(value);
    setDraftError(null);
    setEditing(true);
  }

  function finishEdit(accept: boolean) {
    if (!accept) {
      setEditing(false);
      return;
    }
    const error = validateField(field, draft);
    if (error) {
      setDraftError(error);
      return;
    }
    const text = draft.trim();
    setEditing(false);
    onChange(text);
    onCommit(text);
  }

  function onKeyDown(e: KeyboardEvent<HTMLSpanElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openEditor();
      return;
    }
    const steps: Record<string, number> = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
      PageUp: 10,
      PageDown: -10,
    };
    let next: number | null = null;
    if (e.key in steps) next = stepValue(range, numeric, steps[e.key]! * (e.shiftKey ? 10 : 1));
    else if (e.key === "Home") next = range.min;
    else if (e.key === "End") next = range.max;
    if (next === null) return;
    e.preventDefault();
    const text = formatStepped(range, next);
    onChange(text);
    keyed.current = text;
    if (keyTimer.current) clearTimeout(keyTimer.current);
    keyTimer.current = setTimeout(() => onCommit(keyed.current), KEY_COMMIT_MS);
  }

  function onPointerDown(e: PointerEvent<HTMLSpanElement>) {
    if (e.button !== 0) return;
    drag.current = { x0: e.clientX, v0: numeric, moved: false, last: value };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLSpanElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < PIXELS_PER_STEP) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
    }
    const text = formatStepped(range, stepValue(range, d.v0, Math.round(dx / PIXELS_PER_STEP)));
    if (text !== d.last) {
      d.last = text;
      onChange(text);
    }
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    setDragging(false);
    // A tap or click without movement opens the box for an exact value (the only way to
    // change a custom slider with a phone screen reader).
    if (d.moved) onCommit(d.last);
    else openEditor();
  }

  if (editing) {
    return (
      <span className="live-edit">
        <input
          id={inputId}
          autoFocus
          type="text"
          inputMode="decimal"
          autoComplete="off"
          size={Math.max(4, draft.length + 1)}
          aria-label={`${field.label} (${field.unit}), exact value`}
          aria-invalid={draftError !== null}
          aria-describedby={draftError ? errorId : undefined}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setDraftError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              refocus.current = true;
              finishEdit(true);
              if (validateField(field, draft) !== null) refocus.current = false;
            } else if (e.key === "Escape") {
              e.preventDefault();
              refocus.current = true;
              cancelled.current = true;
              finishEdit(false);
            }
          }}
          onBlur={() => {
            if (cancelled.current) return;
            finishEdit(validateField(field, draft) === null);
          }}
        />
        {field.unit && <>&nbsp;{field.unit}</>}
        {draftError && (
          <span className="live-error" id={errorId} role="alert">
            {draftError}
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      ref={spanRef}
      className={dragging ? "live dragging" : "live"}
      role="slider"
      tabIndex={0}
      aria-label={field.label}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuenow={Number.isFinite(numeric) ? numeric : undefined}
      aria-valuetext={`${shown} ${unitWords ?? field.unit}`.trim()}
      title={`${field.description} Drag sideways, use the arrow keys, or press Enter to type a value.`}
      data-field={field.name}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
        setDragging(false);
      }}
    >
      {shown}
      {field.unit && <>&nbsp;{field.unit}</>}
    </span>
  );
}
