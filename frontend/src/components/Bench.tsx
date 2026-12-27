"use client";

import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";

import { useNowShown } from "@/lib/runs/openedRun";
import type { ModelResponse, ValidationCheck } from "@/lib/api/client";
import { useRunning } from "@/lib/api/running";
import { useQuantData } from "@/lib/quant/dataset";
import { partDrawn } from "@/lib/motion/journey";
import { readings } from "@/lib/workspace/readings";
import { BENCH_CASES, settingsOf } from "@/lib/workspace/settings";
import { checksWarning } from "@/lib/workspace/warnings";
import { AnswerPoints } from "./AnswerPoints";
import { CancelRun } from "./CancelRun";
import type { LessonOnPage } from "./Lesson";
import { GuessFirst, useGuess } from "./GuessFirst";
import { ReportGraphs } from "./ReportGraphs";
import { RunReport } from "./RunReport";
import { WhatHappened } from "./WhatHappened";
import { KeyNumbers, TryThis, useDetailsOpen, usePreviousRun } from "./Workspace";
import { Asked } from "./asked";
import { useShowAnswer } from "./showAnswer";
import { SettingsFoot } from "./StartAgain";
import { useTallSide } from "./useTallSide";

/**
 * The simulator layout for a page that answers with one study: settings on the left; on the
 * right the run button, what the last change did, the key numbers, then the graphs. A page can
 * hold several, each a question of its own.
 */
export function Bench({
  controls,
  action,
  problem = null,
  error = null,
  empty,
  tryThis = [],
  run,
  stale = false,
  comparable = true,
  cases = BENCH_CASES,
  lesson,
  children,
}: {
  controls: ReactNode;
  /** The run button, or nothing while the page has no data to run on. */
  action?: ReactNode;
  /** What to fix before it can run, and why the last run failed: said beside the button. */
  problem?: string | null;
  error?: string | null;
  /** Questions to try, one at a time, above the settings. */
  tryThis?: readonly string[];
  /** The run on screen, and whether the settings have moved on since. */
  run: ModelResponse | null;
  stale?: boolean;
  /** Whether the next run will have the number on screen, so that a guess about it means something. */
  comparable?: boolean;
  /** Choices that bring settings of their own, so a switch between them can be named. */
  cases?: readonly { kind: string; label: string }[];
  /** The page's lesson for a newcomer, above the settings; the questions and sentences wait for its end. */
  lesson?: LessonOnPage;
  /** What the right side says before there is a result. */
  empty: string;
  /** The result, or null before the first run. */
  children: ReactNode;
}) {
  const running = useRunning();
  const previous = usePreviousRun(run);
  const { dataset } = useQuantData();
  const used = run && "dataset" in run ? run.dataset : null;
  const otherData = used !== null && dataset !== null && used.sha256 !== dataset.sha256;
  const guess = useGuess(previous, run, comparable && !otherData);
  const numbers = useMemo(() => (run ? readings(run) : null), [run]);
  useNowShown(run);
  const learning = lesson?.learning;
  const shown = useShowAnswer<HTMLDivElement>(learning ? null : run);
  // On the data pages the bench waits for the data, so it arrives after its page.
  const bench = useRef<HTMLDivElement>(null);
  useTallSide(bench);
  useLayoutEffect(() => {
    if (bench.current) partDrawn(bench.current);
  }, []);
  const settings = (
    <div className="card bench-controls">
      {!learning && tryThis.length > 0 && <TryThis questions={tryThis} heading="h2" />}
      <Asked value={lesson?.asked ?? null}>{guess.watch(controls)}</Asked>
      {!learning && action && <SettingsFoot running={running} />}
    </div>
  );
  return (
    <AnswerPoints previous={previous} current={stale ? null : run}>
      <ReportGraphs>
        <p className="sr-only" aria-live="polite">
          {running ? "Running…" : children ? "The results are on this page." : ""}
        </p>
        <div ref={bench} className="bench">
          {lesson?.card ? (
            <div className={learning ? "ws-side learning" : "ws-side"}>
              {lesson.card}
              {settings}
            </div>
          ) : (
            settings
          )}
          {/* A strip of its own, so a phone can keep it at the bottom of the screen. */}
          <div className="card bench-run">
            {(action || problem || error) && (
              <div className="run-bar">
                {action}
                <CancelRun />
                {problem && (
                  <p className="api-error" role="alert">
                    {problem}
                  </p>
                )}
                {error && (
                  <p className="api-error" role="alert">
                    {error}
                  </p>
                )}
              </div>
            )}
            {stale && !learning && <GuessFirst {...guess.ask} />}
          </div>
          <div className="card bench-result">
            {run && !learning && (
              <div ref={shown} className="bench-answer">
                {!stale && (
                  <WhatHappened
                    previous={previous}
                    current={run}
                    fields={settingsOf(run)}
                    cases={cases}
                    guess={guess.outcome}
                  />
                )}
                {numbers && <KeyNumbers numbers={numbers} stale={stale} />}
              </div>
            )}
            {children ? children : <p className="bench-empty">{empty}</p>}
            {!learning && (
              <RunReport run={stale ? null : run} fields={settingsOf(run)} cases={cases} />
            )}
          </div>
        </div>
      </ReportGraphs>
    </AnswerPoints>
  );
}

/**
 * Tables, assumptions and checks: always one click away, never in front of the result. A check
 * that failed, or could not decide, is said above the fold.
 */
export function BenchDetails({
  checks,
  children,
}: {
  checks?: readonly ValidationCheck[];
  children: ReactNode;
}) {
  const warning = checksWarning(checks);
  const [open, setOpen] = useDetailsOpen();
  return (
    <>
      {warning && <p className="ws-warnings">{warning}</p>}
      <details
        className="bench-details"
        open={open}
        onToggle={(e) => {
          if (e.currentTarget.open !== open) setOpen(e.currentTarget.open);
        }}
      >
        <summary>Full results, checks and assumptions</summary>
        {children}
      </details>
    </>
  );
}
