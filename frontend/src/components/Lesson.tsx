"use client";

import { type Ref, useState } from "react";

import type { LessonPlan, LessonStep, Progress } from "@/lib/lessons/types";
import { Letters } from "./Letters";

/** Which step of a lesson is on, or null. `open` fills in a step's settings and runs them. */
export function useLesson<R>(plan: LessonPlan<R>, open: (step: LessonStep<R>) => void) {
  const [at, setAt] = useState<number | null>(null);
  const go = (to: number | null) => {
    const step = to === null ? undefined : plan.steps[to];
    setAt(step ? to : null);
    if (step) open(step);
  };
  return { plan, at, step: at === null ? null : (plan.steps[at] ?? null), go };
}

/** The lesson beside the simulator: an offer first, then one step at a time. */
export function Lesson<R>({
  lesson: { plan, at, step, go },
  progress,
  ref,
}: {
  lesson: ReturnType<typeof useLesson<R>>;
  progress: Progress;
  ref?: Ref<HTMLElement>;
}) {
  if (at === null || !step)
    return (
      <section className="card lesson lesson-offer" aria-labelledby="lesson-heading">
        <h2 id="lesson-heading">New to this?</h2>
        <p>
          <Letters text={plan.offer} />
        </p>
        <button type="button" onClick={() => go(0)}>
          Show me how it works
        </button>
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
        <Letters text={step.say} />
      </p>
      {look && (
        <button type="button" className="link" onClick={() => showOnPage(look)}>
          {look === "graphs" ? "Show the graphs" : "Show the formula"}
        </button>
      )}
      <p className="lesson-ask">
        <strong>Your turn.</strong> <Letters text={step.ask} />
      </p>
      <p className="lesson-reply" role="status">
        {progress.at === "answered" && <Letters text={progress.reply} />}
        {progress.at === "elsewhere" && "That is a different change. Try the one above, or go on."}
      </p>
      <div className="lesson-steps">
        <button type="button" className="quiet" disabled={at === 0} onClick={() => go(at - 1)}>
          Back
        </button>
        <button
          type="button"
          className={progress.at === "answered" ? undefined : "quiet"}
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
    .querySelector(what === "graphs" ? ".ws-graph" : ".worked")
    ?.scrollIntoView?.({ block: "center", behavior: still ? "auto" : "smooth" });
}
