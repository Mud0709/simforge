import { useMemo } from "react";

import type { ModelResponse } from "@/lib/api/client";
import { explain } from "@/lib/workspace/explain";
import {
  type Case,
  type ChangeField,
  changeSentence,
  hasOwnBefore,
} from "@/lib/workspace/readings";
import { MarkedAnswer } from "./AnswerPoints";

/** After a run, right under it: what the last change did and, where the numbers show it, why. */
const NONE: readonly ChangeField[] = [];

export function WhatHappened({
  previous = null,
  current,
  fields = NONE,
  guess = null,
  preset = null,
  cases,
}: {
  previous?: ModelResponse | null;
  current: ModelResponse;
  /** The form's fields, so a change can be named in words. */
  fields?: readonly ChangeField[];
  /** What came of the guess made before this run. */
  guess?: string | null;
  /** The preset this run came from, if its settings weren't edited since. */
  preset?: string | null;
  /** The page's cases, so a switch between them can be named. */
  cases?: readonly Case[];
}) {
  const change = useMemo(
    () => changeSentence(previous, current, fields, { preset, cases }),
    [previous, current, fields, preset, cases],
  );
  const why = useMemo(() => explain(previous, current), [previous, current]);
  if (!change && !why) return null;
  // A starting run is there to look at; the first run someone makes is compared with it.
  const first = previous === null;
  const result = change && (
    <p data-testid="change-sentence" className={why && !first ? "what-changed" : undefined}>
      {change}
    </p>
  );
  return (
    <div className="what-happened" key={current.metadata.run_id}>
      {guess && (
        <p className="guess-result" data-testid="guess-result">
          {guess}
        </p>
      )}
      {/* On a first run the story comes first, then what to do next. */}
      {!first && result}
      {why && (
        <p data-testid="why">
          {!first && result && hasOwnBefore(current) && "In this run: "}
          <MarkedAnswer text={why} />
        </p>
      )}
      {first && result}
    </div>
  );
}
