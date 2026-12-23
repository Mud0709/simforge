/** Small builders shared by the kit's module definitions. */
import type { Data } from "plotly.js";

import openapi from "@/lib/api/openapi.json";
import { num } from "@/lib/workspace/answers/words";
import type { ChoiceSpec } from "./types";

const schemas = openapi.components.schemas as unknown as Record<
  string,
  { properties: Record<string, { enum?: string[]; default?: unknown }> }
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

/** Two different numbers with enough figures to look different; the same text when they are equal. */
export const apart = (a: number, b: number, text: Text = whole) =>
  distinct([a, b], text) as [string, string];
type Text = (v: number, sig: number) => string;

/** The same for several: numbers that differ never read the same. */
export function distinct(values: readonly number[], text: Text = whole): string[] {
  for (let sig = 3; sig < 6; sig++) {
    const said = values.map((v) => text(v, sig));
    if (values.every((v, i) => values.every((w, j) => near(v, w) || said[i] !== said[j])))
      return said;
  }
  return values.map((v) => text(v, 6));
}
/** Equal up to rounding, on the scale of the numbers themselves. */
export const near = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
