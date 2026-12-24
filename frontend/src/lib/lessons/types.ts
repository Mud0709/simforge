/**
 * A short lesson run on the simulator itself. Each step fills in the settings and runs them, says
 * one idea about what is on screen, and asks for one change. In every text, {v} is a letter of the
 * page, drawn in that letter's colour.
 */
import type { Tone } from "@/lib/fields";

export interface LessonStep<R> {
  title: string;
  /** The step's settings, as the form's own text; the rest are the page's defaults. */
  settings: Readonly<Record<string, string>>;
  /** The idea, about the run these settings give. */
  say: string;
  /** What to change, and what to look for. */
  ask: string;
  /** The one setting `ask` is about, and a value that does what was asked. */
  change: string;
  to: string;
  /** Which other values do too; without it only `to` does. */
  meets?: (value: number, r: R) => boolean;
  /** What that run shows, from its own numbers. */
  reply: string | ((r: R) => string);
  /** The step is about the graphs or the formula, which wait further down the page. */
  show?: "graphs" | "formula";
}

export interface LessonPlan<R> {
  /** The line that offers the lesson. */
  offer: string;
  steps: readonly LessonStep<R>[];
  /** The colours of the letters, where the page draws those quantities in colour. */
  tones?: Tones;
}

export type Tones = Readonly<Record<string, Tone>>;
export type FormText = Readonly<Record<string, string>>;

/** What the run on screen says about a step: nothing tried yet, something else, or an answer. */
export type Progress = { at: "start" | "elsewhere" } | { at: "answered"; reply: string };

const squeezed = (text: string | undefined) => text?.replace(/\s/g, "");

/** The same setting: "2" and "2.0" are, and so are two equal words or lists. */
const same = (a: string | undefined, b: string | undefined) =>
  squeezed(a) === squeezed(b) || (!!a?.trim() && !!b?.trim() && Number(a) === Number(b));

/**
 * `values` are the settings of `run`, `start` those the step began with. Only the asked setting may
 * differ, so the reply is about that change and nothing else.
 */
export function progress<R>(
  step: LessonStep<R>,
  start: FormText,
  values: FormText,
  run: R,
): Progress {
  const moved = Object.keys(start).filter((k) => !same(values[k], start[k]));
  if (moved.length === 0) return { at: "start" };
  const now = values[step.change];
  const met = step.meets ? step.meets(Number(now), run) : same(now, step.to);
  if (moved.length > 1 || moved[0] !== step.change || !met) return { at: "elsewhere" };
  return {
    at: "answered",
    reply: typeof step.reply === "string" ? step.reply : step.reply(run),
  };
}
