"use client";

import { type ReactNode, useRef } from "react";

import { formatSig } from "@/lib/format";

/*
 * Shared pieces of the base theme (docs/DESIGN.md, "The base theme"; styles in
 * src/app/looks/listing.css): the white settings bar over the picture, and the row of preset
 * cards. Each page keeps its own picture, layout and accent.
 */

/** One setting in the white bar: its name, its value, and a slider. */
export function LstField({
  id,
  label,
  value,
  unit = "",
  min,
  max,
  step,
  onChange,
  onCommit,
}: {
  id: string;
  label: string;
  value: number;
  unit?: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** Called when the reader lets go (for pages that rerun the exact lab on release). */
  onCommit?: (v: number) => void;
}) {
  const commit = (e: { currentTarget: HTMLInputElement }) =>
    onCommit?.(Number(e.currentTarget.value));
  return (
    <label className="lst-field" htmlFor={id}>
      <span>{label}</span>
      <b>
        {formatSig(value, 3)}
        {unit && <small> {unit}</small>}
      </b>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
      />
    </label>
  );
}

/** The white bar that holds a page's main settings. */
export function LstSearch({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="lst-search" role="group" aria-label={label}>
      {children}
    </div>
  );
}

/** A row of preset cards under a heading, with arrows that scroll it. */
export function LstCards({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const by = (d: number) => scroller.current?.scrollBy({ left: d * 320, behavior: "smooth" });
  return (
    <>
      <div className="lst-row-head">
        <div>
          <h3>{title}</h3>
          <p>{lead}</p>
        </div>
        <div className="lst-arrows">
          <button type="button" aria-label="Scroll the settings left" onClick={() => by(-1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" aria-label="Scroll the settings right" onClick={() => by(1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
      <div className="lst-cards" ref={scroller}>
        {children}
      </div>
    </>
  );
}

/** One preset card: a picture with the preset's name on it, a headline number, specs, a sentence. */
export function LstCard({
  name,
  picture,
  headline,
  specs,
  text,
  on,
  onClick,
}: {
  name: string;
  picture: ReactNode;
  headline: ReactNode;
  specs: ReactNode;
  text: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}>
      <span className="lst-photo">
        {picture}
        <i>{name}</i>
      </span>
      <b>{headline}</b>
      <span className="lst-specs">{specs}</span>
      <span className="lst-text">{text}</span>
    </button>
  );
}

/** "What changes …": each setting's name and what it does, as a short list of facts. */
export function LstFacts({ items }: { items: [string, string][] }) {
  return (
    <dl className="lst-facts">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
