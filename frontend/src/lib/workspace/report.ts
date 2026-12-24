/** What the one-page report of a run says about its settings, in words and with units. */
import type { ModelResponse, SampleId } from "@/lib/api/client";
import { kitModule } from "@/lib/foundations/kit";
import { fieldOf, fieldsOf, shown, toForm } from "@/lib/foundations/kit/form";
import { isKit } from "@/lib/foundations/kit/ids";
import type { KitModule, KitResponse } from "@/lib/foundations/kit/types";
import { sampleLabel } from "@/lib/quant/dataset";
import { inputFields } from "@/lib/reference/compare";
import { readable } from "../units";
import type { Case, ChangeField } from "./readings";
import { METHOD, typed } from "./readings";

export interface SettingRow {
  label: string;
  value: string;
}

/** Said in a row of its own, or a detail of how the curves are drawn and not of the run. */
const APART = /^(dataset|options|recipe)\.|^recipe_|^n_samples$/;
/** A longer list is cut, and the report says by how much. */
const ITEMS_SHOWN = 8;
const NUMBERS_SHOWN = 24;

/** Settings whose stored name says too little and that no form names. */
const NAMES: Record<string, string> = {
  dt_values: "Time steps",
  rtol: "Relative tolerance",
  atol: "Absolute tolerance",
  sweep_parameter: "Setting swept",
  per_unit: "Size",
  preset: "Shock",
  delta_y: "Δy",
};
/** The same for a unit: a note to whoever fills in the form is no unit. */
const unitOf = (unit: string) =>
  /^(dimensionless|same unit|data's)/.test(unit) ? "" : unit.split(",")[0]!;

const last = (key: string) => key.split(".").at(-1)!;
const plain = (name: string) =>
  NAMES[name] ??
  name
    .replace(/_deg$/, "")
    .replace(/(?<=[a-z])\.(?=[a-z])/, ", ")
    .replaceAll("_", " ");
/** Two choices can both be called "kind": each is named after what it is the kind of. */
const nameOf = (key: string) => {
  const [above, name] = key.split(".").slice(-2);
  return plain(name === "kind" ? above! : last(key));
};
const withUnit = (text: string, unit: string) => {
  if (/^[°%]/.test(unit)) return text + unit;
  if (unit === "year") return text; // "Policy year: 20"
  const one = text === "1" && /^(litre|step|run|period|year|unit|point)s$/.test(unit);
  return `${text} ${one ? unit.slice(0, -1) : unit}`.trim();
};
const label = (text: string) => capital(text.replace(/^The /, ""));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function inWords(value: unknown): string {
  if (typeof value === "number") return typed(value);
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (value === null || value === undefined) return "none";
  if (Array.isArray(value)) {
    if (value.length === 0) return "none";
    const items = value
      .slice(0, typeof value[0] === "object" ? ITEMS_SHOWN : NUMBERS_SHOWN)
      .map(inWords);
    const more = value.length - items.length;
    const between = typeof value[0] === "object" ? "; " : ", ";
    return items.join(between) + (more > 0 ? `${between}and ${more} more` : "");
  }
  if (typeof value === "object")
    return Object.entries(value)
      .filter(([, v]) => v !== null)
      .map(([k, v]) => (typeof v === "object" ? inWords(v) : `${plain(k)} ${inWords(v)}`))
      .join(", ");
  return METHOD[String(value)] ?? plain(String(value));
}

/** The data a Quant run read. Its rows are not in the report, so it says where they came from. */
function dataRow(r: ModelResponse): SettingRow[] {
  const { dataset, recipe_steps: steps } = r as {
    dataset?: { source?: string; sample_id?: string | null };
    recipe_steps?: number;
  };
  if (!dataset?.source) return [];
  const from =
    dataset.source === "sample" && dataset.sample_id
      ? sampleLabel(dataset.sample_id as SampleId)
      : "your own file";
  const cleaned = steps ? `, after ${steps} cleaning ${steps === 1 ? "step" : "steps"}` : "";
  return [{ label: "Data", value: capital(from) + cleaned }];
}

/** Settings a kit page hides because of a choice made above them: they did nothing in this run. */
function idleSettings(r: ModelResponse, stored: Record<string, unknown>): Set<string> {
  if (!isKit(r)) return new Set();
  const kit = kitModule(r) as unknown as KitModule<KitResponse>;
  const values = toForm(kit, stored);
  return new Set(
    fieldsOf(kit)
      .filter((p) => !shown(p, values))
      .map((p) => fieldOf(p).name),
  );
}

/** Every setting of a run, named as on its page where the page names it. */
export function settingRows(
  r: ModelResponse,
  fields: readonly ChangeField[],
  cases: readonly Case[] = [],
): SettingRow[] {
  const units = ("units" in r ? r.units : {}) as Record<string, string>;
  const stored = inputFields(r);
  const idle = idleSettings(r, stored);
  const rows = Object.entries(stored)
    .filter(([key]) => !APART.test(key) && !idle.has(key))
    .flatMap(([key, value]): SettingRow[] => {
      const name = last(key);
      const field = fields.find((f) => f.name === name);
      if (field?.say) return [{ label: label(field.label), value: field.say(value, r) }];
      if (value === null || value === undefined) return [];
      if (field?.units && typeof value === "number") {
        const said = readable(field.units, value); // in the unit its box on the page shows
        return [{ label: label(field.label), value: withUnit(inWords(said.value), said.unit) }];
      }
      const option = cases.find((c) => c.kind === value && (c.field ?? "kind") === name);
      const unit = typeof value === "number" ? unitOf(field?.unit ?? units[name] ?? "") : "";
      return [
        {
          label: label(field?.label ?? nameOf(key)),
          value: withUnit(option?.label ?? inWords(value), unit),
        },
      ];
    });
  return [...dataRow(r), ...rows];
}
