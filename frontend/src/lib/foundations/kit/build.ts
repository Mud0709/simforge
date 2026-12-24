/** Small builders shared by the kit's module definitions. */
import type { Data } from "plotly.js";

import openapi from "@/lib/api/openapi.json";
import { num } from "@/lib/workspace/answers/words";
import { DECIMAL } from "@/lib/fields";
import type { ChoiceSpec, ListSpec } from "./types";

const schemas = openapi.components.schemas as unknown as Record<
  string,
  {
    properties: Record<
      string,
      { enum?: string[]; default?: unknown; minItems?: number; maxItems?: number }
    >;
  }
>;

/** A choice whose options are the contract's, with a name for each (a missing one throws). */
export function choice(
  schema: string,
  name: string,
  label: string,
  names: Record<string, string>,
): ChoiceSpec {
  const prop = schemas[schema]?.properties[name];
  if (!prop?.enum || typeof prop.default !== "string")
    throw new Error(`OpenAPI schema ${schema}.${name} is not a choice with a default`);
  return {
    name,
    label,
    default: prop.default,
    options: prop.enum.map((value) => {
      const text = names[value];
      if (!text) throw new Error(`${schema}.${name}: no label for ${value}`);
      return { value, label: text };
    }),
  };
}

/** A list of numbers, with the contract's length limits and the page's own starting data. */
export function list(
  schema: string,
  name: string,
  label: string,
  start: readonly number[],
): ListSpec {
  const prop = schemas[schema]?.properties[name];
  if (prop?.minItems === undefined || prop.maxItems === undefined)
    throw new Error(`OpenAPI schema ${schema}.${name} is not a list with limits`);
  return { name, label, default: start, min: prop.minItems, max: prop.maxItems };
}

/** The numbers in a box, and what is wrong with the text, if anything is. */
export function readList(
  text: string,
  { min, max }: Pick<ListSpec, "min" | "max">,
): { values: number[]; error: string | null } {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const ok = (p: string) => DECIMAL.test(p) && Number.isFinite(Number(p));
  const bad = parts.findIndex((p) => !ok(p));
  const error =
    bad >= 0
      ? `Value ${bad + 1} ("${parts[bad]}") is not a decimal number`
      : parts.length < min
        ? `Enter at least ${min} values`
        : parts.length > max
          ? `At most ${max} values`
          : null;
  return { values: parts.filter(ok).map(Number), error };
}

export const COLOURS = {
  blue: "#2563eb",
  orange: "#ea580c",
  green: "#16a34a",
  purple: "#9333ea",
  brown: "#9a3412",
  grey: "#64748b",
  loss: "rgba(220, 38, 38, 0.35)",
  money: "rgba(22, 163, 74, 0.18)",
  soft: "rgba(100, 116, 139, 0.2)",
} as const;

interface Drawn {
  id: string;
  label: string;
  x: number[];
  y: number[];
}
type Style = { kind: "line" | "dots" | "area"; colour: string; dash?: "dash" | "dot"; on?: string };

/** Whether a run drew this line: a curve that did not move has no "after". */
export const hasLine = (lines: readonly { id: string }[], id: string) =>
  lines.some((l) => l.id === id);

/**
 * Where each moved curve of an economics graph starts its slide: a line `x_after` where line `x` is,
 * and the price a trade policy sets at the world price.
 */
export function startsOf(lines: readonly Drawn[]): Record<string, { x: number[]; y: number[] }> {
  const byId = new Map(lines.map((l) => [l.id, l]));
  return Object.fromEntries(
    lines.flatMap((l) => {
      const from = byId.get(l.id === "price" ? "world" : l.id.replace(/_after$/, ""));
      return from && from !== l ? [[l.label, { x: from.x, y: from.y }]] : [];
    }),
  );
}

/** The server's lines as traces, in its order, each styled by its id. Unstyled lines are skipped. */
export function traces(lines: readonly Drawn[], styles: Record<string, Style>): Data[] {
  return lines.flatMap(({ id, label, x, y }): Data[] => {
    const style = styles[id];
    if (!style) return [];
    if (style.kind === "area")
      return [
        {
          x: [...x, x[0]!],
          y: [...y, y[0]!],
          name: label,
          mode: "lines",
          fill: "toself",
          fillcolor: style.colour,
          line: { width: 0 },
          hoverinfo: "skip",
        },
      ];
    return [
      {
        x,
        y,
        name: label,
        ...(style.kind === "line"
          ? { mode: "lines", line: { color: style.colour, dash: style.dash } }
          : { mode: "markers", marker: { color: style.colour, size: 10 } }),
      } as Data,
    ];
  });
}

/** Money: whole dollars in full, cents below $100: "$3", "$2025", "$12,400", "$66.67". */
export const money = (v: number, sig = 3) => {
  const a = Math.abs(v);
  const text =
    a >= 1 && a < 100 ? a.toFixed(sig - 1).replace(/\.0+$/, "") : num(a, Math.max(sig, digits(a)));
  return `${v < 0 ? "−" : ""}$${text}`;
};
/** Every whole-number digit counts: 2025 never reads 2030. */
export const whole = (v: number, sig = 3) => num(v, Math.max(sig, digits(v)));
const digits = (v: number) => Math.min(6, Math.floor(Math.log10(Math.max(1, Math.abs(v)))) + 1);

/** The same, with a power of ten where the zeros would run on: "1.05 × 10⁻¹⁵". */
export function compact(v: number, sig = 3): string {
  const size = Math.abs(v);
  if (size === 0 || (size >= 1e-5 && size < 1e10)) return whole(v, sig);
  const [digits, power] = v.toExponential(sig - 1).split("e") as [string, string];
  const raised = [...String(Number(power))].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)] ?? "⁻").join("");
  return `${String(Number(digits)).replace("-", "−")} × 10${raised}`;
}

/** Two different numbers with enough figures to look different; the same text when they are equal. */
export const apart = (a: number, b: number, text: Text = whole) =>
  distinct([a, b], text) as [string, string];
type Text = (v: number, sig: number) => string;

/** The same for several: numbers that differ never read the same. */
export function distinct(values: readonly number[], text: Text = whole): string[] {
  for (let sig = 3; sig < 12; sig++) {
    const said = values.map((v) => text(v, sig));
    if (values.every((v, i) => values.every((w, j) => near(v, w) || said[i] !== said[j])))
      return said;
  }
  return values.map((v) => text(v, 6));
}
/** Equal up to rounding, on the scale of the numbers themselves. */
export const near = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

/** "1 wavelength", "1.5 wavelengths". */
export const wavelengths = (n: number) => `${num(n)} wavelength${num(n) === "1" ? "" : "s"}`;
