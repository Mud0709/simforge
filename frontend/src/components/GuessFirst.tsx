"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import type { ModelResponse } from "@/lib/api/client";
import type { Reading } from "@/lib/workspace/readings";
import { type Way, guessResult, guessTopic, named } from "@/lib/workspace/guess";

const WAYS: readonly [Way, string][] = [
  ["up", "Up"],
  ["down", "Down"],
  ["same", "No change"],
];

/**
 * One guess between two runs. It belongs to the run it was made on: the next run answers it, and
 * the one after that has forgotten it. `watch` goes round the settings, to learn which one moved.
 * `comparable` is false when the next run can't be compared with this one: then nothing is asked.
 */
export function useGuess(
  previous: ModelResponse | null,
  shown: ModelResponse | null,
  comparable = true,
) {
  const id = shown?.metadata.run_id ?? null;
  const [guess, setGuess] = useState<{ way: Way; topic: Reading; on: string } | null>(null);
  const [edits, setEdits] = useState<{ on: string | null; names: readonly string[] }>({
    on: null,
    names: [],
  });
  const names = edits.on === id ? edits.names : [];
  const topic = guessTopic(shown, names.length === 1 ? names[0]! : null);
  const made = guess?.on === id ? guess : null;

  const watch = (settings: ReactNode) => (
    <div
      onChangeCapture={(e: FormEvent) => {
        const { name, dataset } = e.target as HTMLInputElement;
        const edited = name || dataset.setting;
        if (edited && !names.includes(edited)) setEdits({ on: id, names: [...names, edited] });
      }}
    >
      {settings}
    </div>
  );
  return {
    watch,
    ask: {
      // Once a guess is made it keeps its question, whatever else is changed before the run.
      topic: comparable ? (made?.topic ?? topic) : null,
      way: made?.way ?? null,
      onChoose: (way: Way | null) => {
        const about = made?.topic ?? topic;
        setGuess(way && about && id ? { way, topic: about, on: id } : null);
      },
    },
    /** What came of the guess made just before the run on screen. */
    outcome:
      guess && previous && shown && guess.on === previous.metadata.run_id
        ? guessResult(guess.way, guess.topic, previous, shown)
        : null,
  };
}

/** Shown once a setting has moved and before the run: one question, never needed to run. */
export function GuessFirst({
  topic,
  way,
  onChoose,
}: {
  topic: Reading | null;
  way: Way | null;
  onChoose: (way: Way | null) => void;
}) {
  if (!topic) return null;
  return (
    <div className="guess" role="group" aria-label="Guess first">
      <p>Before you run it, guess if you like: which way will {named(topic)} go?</p>
      <div>
        {WAYS.map(([w, label]) => (
          <button
            key={w}
            type="button"
            aria-pressed={way === w}
            onClick={() => onChoose(way === w ? null : w)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
