"use client";

import { type FormEvent, useMemo, useState } from "react";

import type { ModelResponse } from "@/lib/api/client";
import { type Mark, type Question, mark, questionsFor, readAnswer } from "@/lib/practice";
import { Maths } from "./Maths";

const say = (v: number, unit: string) =>
  `${v < 0 ? "−" : ""}${unit.startsWith("$") || unit === "£" ? unit[0] : ""}` +
  `${Math.abs(v).toLocaleString("en", { maximumSignificantDigits: 8, useGrouping: Math.abs(v) >= 1e4 })}` +
  `${unit === "%" || unit === "°" ? unit : /^[$£]$/.test(unit) || !unit ? "" : ` ${unit.replace(/^\$ /, "")}`}`;

/** A question on this page's topic, with a box for the answer and the working behind a click. */
export function Practice({ run }: { run: ModelResponse | null }) {
  const questions = useMemo(() => (run ? questionsFor(run) : []), [run]);
  const [turn, setTurn] = useState(0);
  const question = questions[turn % (questions.length || 1)];
  if (!question) return null;
  return (
    <section className="card practice" aria-labelledby="practice-heading">
      <h2 id="practice-heading">Try one yourself</h2>
      {/* A new question starts with an empty box. */}
      <Ask key={question.id} question={question} />
      {questions.length > 1 && (
        <button type="button" className="link" onClick={() => setTurn((n) => n + 1)}>
          Another question
        </button>
      )}
    </section>
  );
}

function Ask({ question: q }: { question: Question }) {
  const [text, setText] = useState("");
  const [marked, setMarked] = useState<Mark | null>(null);

  function check(e: FormEvent) {
    e.preventDefault();
    const given = readAnswer(text, q.unit);
    setMarked(
      given === null ? { right: false, says: "Type a number, such as 3.5." } : mark(q, given),
    );
  }
  return (
    <>
      <p id={`ask-${q.id}`}>
        <Maths text={q.ask} />
      </p>
      <form onSubmit={check} noValidate>
        <label htmlFor={`answer-${q.id}`}>Your answer</label>
        <input
          id={`answer-${q.id}`}
          inputMode="text"
          autoComplete="off"
          value={text}
          aria-describedby={`ask-${q.id}`}
          onChange={(e) => {
            setText(e.target.value);
            setMarked(null);
          }}
        />
        {q.unit && <span className="unit">{q.unit}</span>}
        <button type="submit">Check</button>
      </form>
      <p className={marked?.right ? "marked marked-right" : "marked"} role="status">
        {marked && <Maths text={marked.says} />}
      </p>
      <details className="working">
        <summary>Show the working</summary>
        <ol>
          {q.steps.map((s) => (
            <li key={s.say}>
              <Maths text={s.say} />:{" "}
              <span className="formula">
                <Maths text={s.calc} whole />{" "}
                <span className="formula-answer">
                  = <strong>{say(s.gives, s.unit)}</strong>
                </span>
              </span>
            </li>
          ))}
        </ol>
        {q.slip && (
          <p className="note">
            A common mistake gives {say(q.slip.value, q.unit)}. <Maths text={q.slip.says} />
          </p>
        )}
      </details>
    </>
  );
}
