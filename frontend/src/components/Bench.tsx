import type { ReactNode } from "react";

import type { ValidationCheck } from "@/lib/api/client";
import { checksWarning } from "@/lib/workspace/warnings";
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
  return (
    <div className="bench">
      <div className="card bench-controls">
        {tryThis.length > 0 && <TryThis questions={tryThis} />}
        {controls}
      </div>
      <div className="card bench-result">
        {answer}
        {children ? children : <p className="bench-empty">{empty}</p>}
      </div>
    </div>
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
