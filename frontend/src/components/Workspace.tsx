"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useNowShown } from "@/lib/runs/openedRun";
import type { ModelResponse } from "@/lib/api/client";
import type { NumericFieldSpec } from "@/lib/fields";
import { isStartingRun } from "@/lib/starting/starting";
import { type Case, type Readings, readingText, readings } from "@/lib/workspace/readings";
import { runWarnings } from "@/lib/workspace/warnings";
import { useAbout } from "./AboutModel";
import { AnswerPoints } from "./AnswerPoints";
import { GuessFirst, useGuess } from "./GuessFirst";
import { LabProvider, RunBar, RunBarIfMissing } from "./playback";
import { usePresetOf } from "./Presets";
import { Practice } from "./Practice";
import { RunName } from "./RunName";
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

/**
 * Settings can sit a screen away from the answer, most of all on a phone. When someone's run
 * arrives and its answer is out of view, scroll to `ref`; the run a page opens on moves nothing.
 */
export function useShowAnswer<T extends HTMLElement>(run: ModelResponse | null) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!run || isStartingRun(run) || !ref.current) return;
    const answer = ref.current.querySelector(".what-happened") ?? ref.current;
    const { top, bottom } = answer.getBoundingClientRect();
    if (top >= 0 && bottom <= window.innerHeight) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    ref.current.scrollIntoView?.({ block: "start", behavior: still ? "auto" : "smooth" });
  }, [run]);
  return ref;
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
  lesson = null,
  learning = null,
  ...regions
}: {
  parameters: ReactNode;
  /** The submit button of the page's form (`form="lab-form"`), shown under the picture. */
  runButton: ReactNode;
  /** The moving picture, when the model has one; it brings its own playback controls. */
  scene?: ReactNode;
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
  /** The page's lesson for a newcomer, above the settings. */
  lesson?: ReactNode;
  /**
   * What a lesson in progress talks about. Until it ends the page shows only that: the lesson, the
   * settings, the picture and the graphs, and the formula when the step is about it.
   */
  learning?: "picture" | "graphs" | "formula" | null;
}) {
  const about = useAbout();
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
    <>
      <RunName run={staleNote ? null : result} />
      <RunReport run={staleNote ? null : result} fields={fields} cases={cases} />
    </>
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
      {/* Beside a scene the settings are few; a longer form would push the question out of sight. */}
      {!filled(scene) && question}
      {watch(guess.watch(parameters))}
      {filled(scene) && question}
    </Section>
  );

  return (
    <AnswerPoints previous={previous} current={staleNote ? null : result}>
      <ReportGraphs>
        <LabProvider runButton={runButton}>
          <p className="sr-only" role="status" aria-live="polite">
            {status}
          </p>
          <div className={filled(scene) ? "workspace" : "workspace no-scene"}>
            {filled(lesson) ? (
              <div className="ws-side">
                {lesson}
                {settings}
              </div>
            ) : (
              settings
            )}
            {filled(scene) ? (
              <section ref={view} className="card ws-view" aria-label="Animation">
                {scene}
                <RunBarIfMissing />
                {happened}
                {formula}
                {name}
              </section>
            ) : (
              <div ref={view} className="card ws-view">
                {graphs}
                <RunBar />
                {happened}
                {formula}
                {name}
              </div>
            )}
            {(filled(scene) || summary || caution || filled(notice)) && (
              <div className="ws-below">
                {notice}
                {caution}
                {filled(scene) && <div className="card ws-graph-card">{graphs}</div>}
                {!learning && summary}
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
            <dt>{item.label}</dt>
            <dd>{readingText(item)}</dd>
          </div>
        ))}
      </dl>
      <p className="note">{numbers.how}. Rounded here; full precision is below.</p>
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
  useEffect(() => {
    if (invalid && ref.current) ref.current.open = true;
  }, [invalid]);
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
