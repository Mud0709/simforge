/**
 * A short lesson run on the simulator itself. Each step fills in the settings and runs them, says
 * one idea about what is on screen, and asks for one change. In every text, {v} is a letter of the
 * page, drawn in that letter's colour.
 */
export interface LessonStep<R> {
  title: string;
  /** Every setting of the step, as the form's own text. */
  settings: Readonly<Record<string, string>>;
  /** The idea, about the run these settings give. */
  say: string;
  /** What to change, and what to look for. */
  ask: string;
  /** The one setting `ask` is about, and whether its new value does what was asked. */
  change: string;
  meets: (value: number, r: R) => boolean;
  /** What that run shows, from its own numbers. */
  reply: (r: R) => string;
  /** The step is about the graphs or the formula, which wait further down the page. */
  show?: "graphs" | "formula";
}

export interface LessonPlan<R> {
  /** The line that offers the lesson. */
  offer: string;
  steps: readonly LessonStep<R>[];
}

/** What the run on screen says about a step: nothing tried yet, something else, or an answer. */
export type Progress = { at: "start" | "elsewhere" } | { at: "answered"; reply: string };

/** Only the asked setting may differ, so the reply is about that change and nothing else. */
export function progress<R>(
  step: LessonStep<R>,
  setup: Readonly<Record<string, unknown>>,
  run: R,
): Progress {
  const moved = Object.keys(step.settings).filter((k) => setup[k] !== Number(step.settings[k]));
  if (moved.length === 0) return { at: "start" };
  return moved.length === 1 &&
    moved[0] === step.change &&
    step.meets(Number(setup[step.change]), run)
    ? { at: "answered", reply: step.reply(run) }
    : { at: "elsewhere" };
}
