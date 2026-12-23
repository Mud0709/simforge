"use client";

import { isValidElement, useEffect, useRef, type ReactNode } from "react";

import type { ModelResponse, ValidationCheck } from "@/lib/api/client";
import { useRunning } from "@/lib/api/running";
import { checksWarning } from "@/lib/workspace/warnings";
import { AnswerPoints } from "./AnswerPoints";
import { CancelRun } from "./CancelRun";
import { TryThis } from "./Workspace";

/**
 * The Quant pages' version of the simulator layout: settings and the run button on the left,
 * what came out on the right, graphs first. A page can hold several, each a question of its own.
 */
export function Bench({
  controls,
  empty,
  tryThis = [],
  answer = null,
  children,
}: {
  controls: ReactNode;
  /** Questions to try, one at a time, above the settings. */
  tryThis?: readonly string[];
  /** `<WhatHappened>` for the run on screen, or null when there is none or it is out of date. */
  answer?: ReactNode;
  /** What the right side says before there is a result. */
  empty: string;
  /** The result, or null before the first run. */
  children: ReactNode;
}) {
  // Long forms put the run button far below the answer: bring a new answer into view.
  const running = useRunning();
  const shown = useRef<HTMLDivElement>(null);
  const { previous = null, current: run = null } = isValidElement<{
    previous?: ModelResponse | null;
    current?: ModelResponse;
  }>(answer)
    ? answer.props
    : {};
  useEffect(() => {
    const box = run ? shown.current?.getBoundingClientRect() : null;
    if (!box || (box.top >= 0 && box.bottom <= window.innerHeight)) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    shown.current?.scrollIntoView?.({ block: "start", behavior: still ? "auto" : "smooth" });
  }, [run]);
  return (
    <AnswerPoints previous={previous} current={run}>
      <p className="sr-only" aria-live="polite">
        {running ? "Running…" : children ? "The results are on this page." : ""}
      </p>
      <div className="bench">
        <div className="card bench-controls">
          {tryThis.length > 0 && <TryThis questions={tryThis} heading="h2" />}
          {controls}
          <CancelRun />
        </div>
        <div className="card bench-result">
          {answer && (
            <div ref={shown} className="bench-answer">
              {answer}
            </div>
          )}
          {children ? children : <p className="bench-empty">{empty}</p>}
        </div>
      </div>
    </AnswerPoints>
  );
}

/**
 * Assumptions and checks: always one click away, never in front of the result. A check that
 * failed, or could not decide, is said above the fold.
 */
export function BenchDetails({
  checks,
  children,
}: {
  checks?: readonly ValidationCheck[];
  children: ReactNode;
}) {
  const warning = checksWarning(checks);
  return (
    <>
      {warning && <p className="ws-warnings">{warning}</p>}
      <details className="bench-details">
        <summary>Assumptions and checks</summary>
        {children}
      </details>
    </>
  );
}
