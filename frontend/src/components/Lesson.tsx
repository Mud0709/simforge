"use client";

import { type ReactNode, type Ref, useEffect, useState } from "react";

import type { ModelResponse } from "@/lib/api/client";
import { useRunning } from "@/lib/api/running";
import {
  type FormText,
  type LessonPlan,
  type LessonStep,
  type Progress,
  progress,
} from "@/lib/lessons/types";
import { Letters } from "./Letters";
import { useShowAnswer } from "./showAnswer";

/** What a page needs to know about its lesson. */
export interface LessonOnPage {
  card: ReactNode;
  /** What the step on screen is about; null while no lesson is on. */
  learning: "picture" | "graphs" | "formula" | null;
  /** The setting the step asks to change. */
  asked: string | null;
  /** Spread into a request: a lesson's runs are exercises and stay out of the saved runs. */
  unsaved: { save_experiment?: false };
}

/** Presses Run: the button of the page's form, or the one a study page has above its result. */
export function pressRun() {
  const form = document.getElementById("lab-form") as HTMLFormElement | null;
  if (form) form.requestSubmit();
  else document.querySelector<HTMLButtonElement>(".bench-run .run-bar > button")?.click();
}

/**
 * A page's lesson. Opening a step fills in the form (`fill`) and then presses Run, so a step is an
 * ordinary run of the page.
 */
export function useLesson<R extends ModelResponse>({
  plan,
  defaults,
  values,
  fill,
  result,
  stale,
}: {
  plan: LessonPlan<R> | undefined;
  /** The page's default settings and the ones in the form now, as text. */
  defaults: FormText;
  values: FormText;
  /** Puts a step's settings in the form; a promise when it has to load data first. */
  fill: (values: Record<string, string>) => void | Promise<void>;
  result: R | null;
  /** The settings have moved on since `result`. */
  stale: boolean;
}): LessonOnPage {
  const [at, setAt] = useState<number | null>(null);
  const [opened, setOpened] = useState(0);
  const [failed, setFailed] = useState(false);
  const step = (at !== null && plan?.steps[at]) || null;
  const card = useShowAnswer<HTMLElement>(step ? result : null);
  // Only after the filled-in form is on the page can it be sent.
  useEffect(() => {
    if (opened > 0) pressRun();
  }, [opened]);

  const go = (to: number | null) => {
    const next = (to !== null && plan?.steps[to]) || null;
    setFailed(false);
    if (!next) {
      setAt(null);
      return;
    }
    const open = () => {
      setAt(to);
      setOpened((n) => n + 1);
    };
    const filled = fill({ ...defaults, ...next.settings });
    if (filled) filled.then(open, () => setFailed(true));
    else open();
  };
  return {
    card: plan && (
      <LessonCard
        ref={card}
        plan={plan}
        at={step ? at : null}
        go={go}
        failed={failed}
        progress={
          step && result && !stale
            ? progress(step, { ...defaults, ...step.settings }, values, result)
            : { at: "start" }
        }
      />
    ),
    learning: step && (step.show ?? "picture"),
    asked: step?.change ?? null,
    unsaved: step ? { save_experiment: false } : {},
  };
}

/** The lesson beside the simulator: an offer first, then one step at a time. */
function LessonCard<R>({
  plan,
  at,
  go,
  failed,
  progress,
  ref,
}: {
  plan: LessonPlan<R>;
  at: number | null;
  go: (to: number | null) => void;
  /** The step's data didn't load. */
  failed: boolean;
  progress: Progress;
  ref?: Ref<HTMLElement>;
}) {
  const running = useRunning();
  const problem = failed && (
    <p className="api-error" role="alert">
      The data didn’t load. Try again.
    </p>
  );
  const step: LessonStep<R> | undefined = at === null ? undefined : plan.steps[at];
  if (at === null || !step)
    return (
      <section className="card lesson lesson-offer" aria-labelledby="lesson-heading">
        <h2 id="lesson-heading">New to this?</h2>
        <p>
          <Letters text={plan.offer} tones={plan.tones} />
        </p>
        <button type="button" onClick={() => go(0)}>
          Show me how it works
        </button>
        {problem}
      </section>
    );
  const last = at === plan.steps.length - 1;
  const look = step.show;
  return (
    <section ref={ref} className="card lesson" aria-labelledby="lesson-heading">
      <p className="lesson-count">
        Step {at + 1} of {plan.steps.length}
        <button type="button" className="link" onClick={() => go(null)}>
          Leave the lesson
        </button>
      </p>
      <h2 id="lesson-heading">{step.title}</h2>
      <p>
        <Letters text={step.say} tones={plan.tones} />
      </p>
      {look && (
        <button type="button" className="link" onClick={() => showOnPage(look)}>
          {look === "graphs" ? "Show the graphs" : "Show the formula"}
        </button>
      )}
      <p className="lesson-ask">
        <strong>Your turn.</strong> <Letters text={step.ask} tones={plan.tones} />
      </p>
      <p className="lesson-reply" role="status">
        {progress.at === "answered" && <Letters text={progress.reply} tones={plan.tones} />}
        {progress.at === "elsewhere" && "That is a different change. Try the one above, or go on."}
      </p>
      {problem}
      <div className="lesson-steps">
        <button
          type="button"
          className="quiet"
          disabled={at === 0 || running}
          onClick={() => go(at - 1)}
        >
          Back
        </button>
        <button
          type="button"
          className={progress.at === "answered" ? undefined : "quiet"}
          disabled={running}
          onClick={() => go(last ? null : at + 1)}
        >
          {last ? "Finish" : "Next step"}
        </button>
      </div>
    </section>
  );
}

function showOnPage(what: "graphs" | "formula") {
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  document
    .querySelector(what === "graphs" ? ".ws-graph, .bench-result .graph" : ".worked")
    ?.scrollIntoView?.({ block: "center", behavior: still ? "auto" : "smooth" });
}
