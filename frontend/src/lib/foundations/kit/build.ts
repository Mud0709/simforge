/** Small builders shared by the kit's module definitions. */
import type { Data } from "plotly.js";

import openapi from "@/lib/api/openapi.json" with { type: "json" };
import { DECIMAL } from "@/lib/fields";
export * from "./money";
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
  plain?: string,
): ChoiceSpec {
  const prop = schemas[schema]?.properties[name];
  if (!prop?.enum || typeof prop.default !== "string")
    throw new Error(`OpenAPI schema ${schema}.${name} is not a choice with a default`);
  return {
    name,
    label,
    default: prop.default,
    plain,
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
  plain?: string,
): ListSpec {
  const prop = schemas[schema]?.properties[name];
  if (prop?.minItems === undefined || prop.maxItems === undefined)
    throw new Error(`OpenAPI schema ${schema}.${name} is not a list with limits`);
  return { name, label, default: start, min: prop.minItems, max: prop.maxItems, plain };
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
