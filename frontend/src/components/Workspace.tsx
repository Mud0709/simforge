"use client";

import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useNowShown } from "@/lib/runs/openedRun";
import type { ModelResponse } from "@/lib/api/client";
import { useRunning } from "@/lib/api/running";
import type { NumericFieldSpec } from "@/lib/fields";
import { isStartingRun } from "@/lib/starting/starting";
import { type Case, type Readings, readingText, readings } from "@/lib/workspace/readings";
import { runPath } from "@/lib/share/setup";
import { runWarnings } from "@/lib/workspace/warnings";
import type { LessonOnPage } from "./Lesson";
import { useAbout } from "./AboutModel";
import { AnswerPoints } from "./AnswerPoints";
import { GuessFirst, useGuess } from "./GuessFirst";
import { Maths } from "./Maths";
import { LabProvider, RunBar, RunBarIfMissing } from "./playback";
import { usePresetOf } from "./Presets";
import { Practice } from "./Practice";
import { RunName } from "./RunName";
import { CopyLink } from "./CopyLink";
import { MeasureCard } from "./MeasureCard";
import { FlagProvider, TargetCard, useTargets } from "./Targets";
import { Asked } from "./asked";
import { useShowAnswer } from "./showAnswer";
import { SettingsFoot } from "./StartAgain";
import { useRefusedField } from "./useRefusedField";
import { useTallSide } from "./useTallSide";
import { ReportGraphs } from "./ReportGraphs";
import { RunReport } from "./RunReport";
import { WhatHappened } from "./WhatHappened";
import { WorkedFormula } from "./WorkedFormula";

type OutputRegion = "visualisation" | "results" | "assumptions" | "validation";

/** Regions whose content depends on the inputs, and so can go out of date. */
const INPUT_DEPENDENT: ReadonlySet<OutputRegion> = new Set([
  "visualisation",
  "results",
  "validation",
]);

/** The note every lab shows when its inputs no longer match the results on screen. */
export const STALE_INPUTS_NOTE =
  "The inputs have changed since these results were computed. Run again to update them; " +
  "the results below are for the previous inputs.";

/** The status line for a lab's run button: running, or the run that is shown. */
export function runStatus(
  status: "idle" | "running",
  result: { metadata: { run_id: string } } | null,
): string {
  if (status === "running") return "Running…";
  if (isStartingRun(result)) return "Showing the run for the starting settings.";
  return result ? `Run complete. Showing run ${result.metadata.run_id}.` : "";
}

/** The run shown before this one, on this page, in this visit. */
export function usePreviousRun<T extends ModelResponse>(result: T | null): T | null {
  const [runs, setRuns] = useState<{ previous: T | null; current: T | null }>({
    previous: null,
    current: result,
  });
  // React's "adjust state while rendering" pattern: no frame shows the old pair.
  if (result && result !== runs.current) setRuns({ previous: runs.current, current: result });
  return result && result !== runs.current ? runs.current : runs.previous;
}

const DETAILS_KEY = "simforge.workspace.details";

/** Whether the full results and checks are open; the browser remembers the choice. */
export function useDetailsOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only state on mount
      if (localStorage.getItem(DETAILS_KEY) === "open") setOpen(true);
    } catch {
      // Storage can be blocked: the section then simply starts closed.
    }
  }, []);
  return [
    open,
    (next) => {
      setOpen(next);
      try {
        localStorage.setItem(DETAILS_KEY, next ? "open" : "closed");
      } catch {
        // As above.
      }
    },
  ];
}

/**
 * The simulator page every lab model uses, in the order a person needs it: set it up (left),
 * run it and watch (the picture, or the main graph when the model has nothing to animate), read
 * the graph and a few numbers, then see what the last change did. The full-precision results,
 * the comparison with a pinned run, the checks and the assumptions are one click away.
 */
export function Workspace({
  parameters,
  runButton,
  scene = null,
  diagramFirst = false,
  tryThis = [],
  fields = [],
  cases,
  result = null,
  previous = null,
  placeholders,
  status = "",
  staleNote = null,
  reference = null,
  notice = null,
  lesson,
  ...regions
}: {
  parameters: ReactNode;
  /** The submit button of the page's form (`form="lab-form"`), shown under the picture. */
  runButton: ReactNode;
  /** The moving picture, when the model has one; it brings its own playback controls. */
  scene?: ReactNode;
  /** Shows the graph right under the answer, where it is the diagram that the exam asks for. */
  diagramFirst?: boolean;
  /** Questions to try, one at a time. */
  tryThis?: readonly string[];
  /** The form's fields, so a change can be named in words. */
  fields?: readonly NumericFieldSpec[];
  /** The page's cases, when it has buttons or a list to switch between them. */
  cases?: readonly Case[];
  /** The run on screen and the one before it: the numbers and the sentence come from these. */
  result?: ModelResponse | null;
  previous?: ModelResponse | null;
  /** The page's graphs, or null/false before there is a result. */
  visualisation: ReactNode;
  results: ReactNode;
  assumptions: ReactNode;
  validation: ReactNode;
  /** What each output region says before there is anything to show. */
  placeholders: Record<OutputRegion, string>;
  /** A short line read out by screen readers when it changes (the regions are not). */
  status?: string;
  /** When set, the shown results no longer match the inputs. */
  staleNote?: string | null;
  /** The reference run (pinned or loading); omitted when absent. */
  reference?: ReactNode;
  /** What a reader must know about the reference run without opening the details. */
  notice?: ReactNode;
  /**
   * The page's lesson for a newcomer, above the settings. Until it ends the page shows only what it
   * is about: the settings, the picture and the graphs, and the formula when the step needs it.
   */
  lesson?: LessonOnPage;
}) {
  const about = useAbout();
  const learning = lesson?.learning;
  const running = useRunning();
  const { preset, watch } = usePresetOf(result);
  const [detailsOpen, setDetailsOpen] = useDetailsOpen();
  const numbers = useMemo(() => (result ? readings(result) : null), [result]);
  useNowShown(result);
  const filled = (c: ReactNode) => c !== null && c !== undefined && c !== false;

  const body = (id: OutputRegion) => {
    const content = regions[id];
    return (
      <>
        {filled(content) && staleNote && INPUT_DEPENDENT.has(id) && (
          <p className="stale">{staleNote}</p>
        )}
        {filled(content) ? content : <p className="empty">{placeholders[id]}</p>}
      </>
    );
  };

  const graphs = (
    <Section
      id="visualisation"
      title="Visualisation"
      className={filled(scene) ? "ws-graph" : "ws-graph ws-graph-main"}
    >
      {body("visualisation")}
    </Section>
  );
  const warnings = useMemo(() => (result ? runWarnings(result) : []), [result]);
  const summary = numbers && <KeyNumbers numbers={numbers} stale={!!staleNote} card />;
  const guess = useGuess(previous, result);
  const field = useRefusedField();
  const page = useRef<HTMLDivElement>(null);
  useTallSide(page);
  const targets = useTargets(staleNote ? null : result, result, !!learning);
  const link = useMemo(() => (result && !staleNote ? runPath(result) : null), [result, staleNote]);
  const view = useShowAnswer<HTMLDivElement>(learning ? null : result);
  // While the settings no longer match the run, the sentences would describe something else.
  const happened =
    result &&
    !learning &&
    (staleNote ? (
      <GuessFirst {...guess.ask} />
    ) : (
      <WhatHappened
        previous={previous}
        current={result}
        fields={fields}
        preset={preset}
        cases={cases}
        guess={guess.outcome}
      />
    ));
  // The numbers in the formula are the run's, so they go when the settings no longer match it.
  const formula = (!learning || learning === "formula") && (
    <WorkedFormula run={staleNote ? null : result} />
  );
  const name = !learning && (
    <div className="run-foot">
      <RunName run={staleNote ? null : result} />
      <RunReport run={staleNote ? null : result} fields={fields} cases={cases} />
      <CopyLink path={link} label="Copy link to this setup" />
    </div>
  );
  const question = !learning && tryThis.length > 0 && <TryThis questions={tryThis} />;
  const caution = warnings.length > 0 && (
    <ul className="card ws-warnings" aria-label="Before you use these numbers">
      {warnings.map((w) => (
        <li key={w}>{w}</li>
      ))}
    </ul>
  );

  const settings = (
    <Section id="parameters" title="Parameters" className="ws-parameters">
      {question}
      <Asked value={lesson?.asked ?? null}>{watch(guess.watch(parameters))}</Asked>
      {/* The picture's own Run is a screen away from the step on a small window. */}
      {learning && (
        <button type="submit" form="lab-form" className="lesson-run" disabled={running}>
          {running ? "Running…" : "Run"}
        </button>
      )}
      {!learning && <SettingsFoot running={running} />}
    </Section>
  );

  return (
    <AnswerPoints previous={previous} current={staleNote ? null : result}>
      <ReportGraphs>
        <LabProvider
          runButton={
            <>
              {runButton}
              {field.refused && <p className="api-error">{field.refused}</p>}
            </>
          }
        >
          <p className="sr-only" role="status" aria-live="polite">
            {status}
          </p>
          <div
            ref={page}
            className={filled(scene) ? "workspace" : "workspace no-scene"}
            {...field.watch}
          >
            {lesson?.card ? (
              <div className={learning ? "ws-side learning" : "ws-side"}>
                {lesson.card}
                {settings}
              </div>
            ) : (
              settings
            )}
            {/* One element before and after the first result: the page is still moving in when that
                arrives, and the browser ends the animation if the piece it moves is replaced. */}
            <section
              ref={view}
              className="card ws-view"
              aria-label={filled(scene) ? "Animation" : undefined}
            >
              <FlagProvider target={learning ? null : targets.target}>
                {filled(scene) ? scene : graphs}
              </FlagProvider>
              {filled(scene) ? <RunBarIfMissing /> : <RunBar />}
              {!learning && <TargetCard on={targets} />}
              {happened}
              {filled(scene) && diagramFirst && <div className="ws-diagram">{graphs}</div>}
              {formula}
              {name}
            </section>
            <button
              type="button"
              className="secondary to-settings"
              onClick={() => page.current?.querySelector(".ws-parameters")?.scrollIntoView()}
            >
              Settings
            </button>
            {(filled(scene) || summary || caution || filled(notice)) && (
              <div className="ws-below">
                {notice}
                {caution}
                {filled(scene) && !diagramFirst && (
                  <div className="card ws-graph-card">{graphs}</div>
                )}
                {!learning && summary}
                {!learning && <MeasureCard run={staleNote ? null : result} />}
                {!learning && <Practice run={result} />}
              </div>
            )}
          </div>
          <details
            className="card ws-details"
            open={detailsOpen}
            onToggle={(e) => {
              if (e.currentTarget.open !== detailsOpen) setDetailsOpen(e.currentTarget.open);
            }}
          >
            <summary>Full results, checks and assumptions</summary>
            <div className="ws-main">
              <Section id="results" title="Results">
                {body("results")}
              </Section>
              <Section id="validation" title="Validation">
                {body("validation")}
              </Section>
              {filled(reference) && (
                <Section id="reference" title="Reference run">
                  {reference}
                </Section>
              )}
              <Section id="assumptions" title="Assumptions">
                {body("assumptions")}
              </Section>
              {filled(about) && (
                <Section id="about" title="How the model works">
                  {about}
                </Section>
              )}
            </div>
          </details>
        </LabProvider>
      </ReportGraphs>
    </AnswerPoints>
  );
}

/** The few numbers a page is about, and in a few words how they were obtained. */
export function KeyNumbers({
  numbers,
  stale,
  card = false,
}: {
  numbers: Readings;
  stale: boolean;
  card?: boolean;
}) {
  return (
    <section className={card ? "card ws-readings" : "ws-readings"} aria-label="Key numbers">
      {stale && <p className="stale">For the previous settings. Run again to update.</p>}
      <dl>
        {numbers.items.map((item) => (
          <div key={item.label}>
            <dt>
              <Maths text={item.label} />
            </dt>
            {/* A new value is a new element, so it comes in with a small movement (motion.css). */}
            <dd key={readingText(item)}>{readingText(item)}</dd>
          </div>
        ))}
      </dl>
      <p className="note">
        <Maths text={numbers.how} />. Rounded here; full precision is below.
      </p>
    </section>
  );
}

/** One question at a time, beside the settings that answer it. */
export function TryThis({
  questions,
  heading: Heading = "h3",
}: {
  questions: readonly string[];
  /** One level below the heading it sits under. */
  heading?: "h2" | "h3";
}) {
  const [at, setAt] = useState(0);
  return (
    <aside className="try-this" aria-label="Try this">
      <Heading className="try-this-title">Try this</Heading>
      <p>{questions[at % questions.length]}</p>
      {questions.length > 1 && (
        <button type="button" className="link" onClick={() => setAt((n) => n + 1)}>
          Another question
        </button>
      )}
    </aside>
  );
}

/** Settings most people never touch, folded away; they open by themselves if one is wrong. */
export function MoreSettings({
  title,
  invalid = false,
  children,
}: {
  title: string;
  invalid?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const asked = useContext(Asked);
  useEffect(() => {
    // Also when a lesson asks for a setting in here.
    if (ref.current && (invalid || (asked && ref.current.querySelector(".asked"))))
      ref.current.open = true;
  }, [invalid, asked]);
  return (
    <details className="more-settings" ref={ref}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}

function Section({
  id,
  title,
  className,
  children,
}: {
  id: string;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const headingId = `ws-${id}-heading`;
  return (
    <section className={`ws-section ${className ?? ""}`} aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {children}
    </section>
  );
}
