import { useMemo } from "react";

import type { ModelResponse } from "@/lib/api/client";
import type { NumericFieldSpec } from "@/lib/fields";
import { explain } from "@/lib/workspace/explain";
import { changeSentence } from "@/lib/workspace/readings";
import { MarkedAnswer } from "./AnswerPoints";

/** After a run, right under it: what the last change did and, where the numbers show it, why. */
const NONE: readonly NumericFieldSpec[] = [];

export function WhatHappened({
  previous = null,
  current,
  fields = NONE,
  preset = null,
  cases,
}: {
  previous?: ModelResponse | null;
  current: ModelResponse;
  /** The form's fields, so a change can be named in words. */
  fields?: readonly Pick<NumericFieldSpec, "name" | "label" | "unit">[];
  /** The preset this run came from, if its settings weren't edited since. */
  preset?: string | null;
  /** The page's cases, so a switch between them can be named. */
  cases?: readonly { kind: string; label: string }[];
}) {
  const change = useMemo(
    () => changeSentence(previous, current, fields, { preset, cases }),
    [previous, current, fields, preset, cases],
  );
  const why = useMemo(() => explain(previous, current), [previous, current]);
  if (!change && !why) return null;
  const first = previous === null;
  const result = change && (
    <p data-testid="change-sentence" className={why && !first ? "what-changed" : undefined}>
      {change}
    </p>
  );
  return (
    <div className="what-happened">
      {/* On a first run the story comes first, then what to do next. */}
      {!first && result}
      {why && (
        <p data-testid="why">
          <MarkedAnswer text={why} />
        </p>
      )}
      {first && result}
    </div>
  );
}
