"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { Assumption, ModelResponse, ValidationCheck } from "@/lib/api/client";
import { pageOf } from "@/lib/runs/pages";
import { isStartingRun } from "@/lib/starting/starting";
import { explain } from "@/lib/workspace/explain";
import { type Case, type ChangeField, readingText, readings } from "@/lib/workspace/readings";
import { settingRows } from "@/lib/workspace/report";
import { runWarnings } from "@/lib/workspace/warnings";
import { AnswerPoints, MarkedAnswer } from "./AnswerPoints";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { type Drawn, Printed, useOpenGraphs } from "./ReportGraphs";

/** More would not fit on the page beside the settings and assumptions. */
const GRAPHS_SHOWN = 1;

const MM = 96 / 25.4;
/** An A4 page less the margins of the print style, and room for two lines that break differently. */
const PAGE_HEIGHT = (297 - 2 * 12 - 12) * MM;
const GRAPH = { tallest: 320, shortest: 170 };
/** Text size in points: how much it gives way at a time, and the size it never goes below. */
const TEXT = { usual: 9.5, step: 0.25, smallest: 7.5 };
/** A phone shows the report in one narrow column, whose height says nothing about the page. */
const PAPER_WIDTH = 186 * MM;

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** The button under a run that opens its one-page report. */
export function RunReport({
  run,
  fields,
  cases,
}: {
  /** The run on screen, or null when there is none or the settings have moved on. */
  run: ModelResponse | null;
  fields: readonly ChangeField[];
  cases?: readonly Case[];
}) {
  const openGraphs = useOpenGraphs();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<{ run: ModelResponse; graphs: Drawn[] } | null>(null);
  if (!run) return null;
  const close = () => {
    setOpen(null);
    setTimeout(() => {
      window.dispatchEvent(new Event("resize")); // graphs hidden meanwhile fit their box again
      button.current?.focus();
    });
  };
  return (
    <div className="report-open">
      <button
        ref={button}
        type="button"
        className="secondary"
        onClick={() => setOpen({ run, graphs: openGraphs().slice(0, GRAPHS_SHOWN) })}
      >
        One-page report
      </button>
      {open &&
        createPortal(
          <Report {...open} fields={fields} cases={cases} onClose={close} />,
          document.body,
        )}
    </div>
  );
}

/**
 * One A4 page about one run: its question, answer, settings, numbers, graph and assumptions. It
 * takes the place of the page while it is open, so what is on screen is what gets printed.
 */
function Report({
  run,
  graphs,
  fields,
  cases,
  onClose,
}: {
  run: ModelResponse;
  graphs: Drawn[];
  fields: readonly ChangeField[];
  cases?: readonly Case[];
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The graph gives way to a long list of settings, so the report stays on one page. When it can
  // give no more, the text does: how much room the text needs depends on the reader's own font.
  const paper = useRef<HTMLElement>(null);
  const [graphHeight, setGraphHeight] = useState(GRAPH.tallest);
  useLayoutEffect(() => {
    const el = paper.current;
    if (!el) return;
    const { paddingTop, paddingBottom } = getComputedStyle(el);
    const over = () =>
      el.scrollHeight - parseFloat(paddingTop) - parseFloat(paddingBottom) - PAGE_HEIGHT;
    const givesWay = GRAPH.tallest - GRAPH.shortest;
    if (el.clientWidth >= PAPER_WIDTH)
      for (let size = TEXT.usual; over() > givesWay && size > TEXT.smallest;)
        el.style.fontSize = `${(size -= TEXT.step)}pt`;
    if (over() > 0) setGraphHeight(Math.max(GRAPH.shortest, Math.floor(GRAPH.tallest - over())));
  }, []);
  useEffect(() => {
    const scrolled = window.scrollY;
    document.body.classList.add("reporting");
    window.scrollTo(0, 0);
    heading.current?.focus();
    return () => {
      document.body.classList.remove("reporting");
      window.scrollTo(0, scrolled);
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { name, question, href } = pageOf(run.model.id);
  const answer = useMemo(() => explain(null, run), [run]);
  const numbers = readings(run);
  const settings = settingRows(run, fields, cases);
  const cautions = runWarnings(run);
  const assumptions = ("assumptions" in run ? run.assumptions : []) as Assumption[];
  const checks = ("checks" in run ? run.checks : []) as ValidationCheck[];
  const judged = checks.filter((c) => c.passed !== null);
  const passed = judged.filter((c) => c.passed).length;
  const { metadata, model } = run;

  return (
    <Printed.Provider value={true}>
      <AnswerPoints previous={null} current={run}>
        <div className="report-view">
          <div className="report-bar">
            <button type="button" onClick={() => window.print()}>
              Print or save as PDF
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Back to the page
            </button>
            <p>It shows the graph that was open. To use another one, go back and open its tab.</p>
          </div>
          <article ref={paper} className="report" aria-labelledby="report-title">
            <header>
              <h1 id="report-title" ref={heading} tabIndex={-1}>
                {name}
              </h1>
              {question && <p className="report-question">{question}</p>}
            </header>
            {answer && (
              <p className="report-answer">
                <MarkedAnswer text={answer} />
              </p>
            )}
            {cautions.length > 0 && (
              <ul className="report-cautions" aria-label="Before you use these numbers">
                {cautions.map((c) => (
                  <li key={c}>{c.replace("the checks below", "the checks on its page")}</li>
                ))}
              </ul>
            )}
            <div className="report-tables">
              <section>
                <h2>Settings</h2>
                <dl>
                  {settings.map((s, i) => (
                    <div key={i}>
                      <dt>
                        <Maths text={s.label} />
                      </dt>
                      <dd>{s.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              {numbers && (
                <section>
                  <h2>Results</h2>
                  <dl>
                    {numbers.items.map((item) => (
                      <div key={item.label}>
                        <dt>
                          <Maths text={item.label} />
                        </dt>
                        <dd>{readingText(item)}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="report-small">{numbers.how}. Rounded.</p>
                </section>
              )}
            </div>
            {graphs.map((g) => (
              <figure key={g.title}>
                <figcaption>{g.title}</figcaption>
                <PlotlyChart {...g} height={graphHeight} />
              </figure>
            ))}
            {assumptions.length > 0 && (
              <section className="report-assumptions">
                <h2>What the model assumes</h2>
                <ul>
                  {assumptions.map((a) => (
                    <li key={a.id}>
                      <Maths text={a.statement} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <footer className="report-small">
              {judged.length > 0 && (
                <p>
                  {passed} of the {judged.length} checks made on this run passed.
                </p>
              )}
              <p>
                Worked out by SimForge, {window.location.host}
                {href}, on {when(metadata.created_at)}. {model.name}, version {model.version}
                {isStartingRun(run) ? ", with the page's starting settings" : ""}. This is a
                simulation, not a measurement.
              </p>
              <p>Fingerprint of the settings: {metadata.input_hash.slice(0, 16)}</p>
            </footer>
          </article>
        </div>
      </AnswerPoints>
    </Printed.Provider>
  );
}
