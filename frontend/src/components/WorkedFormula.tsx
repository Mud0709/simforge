import { memo, useMemo } from "react";

import type { ModelResponse } from "@/lib/api/client";
import { worked } from "@/lib/worked";

/** The page's main formula with the numbers of the run on screen, right under the answer. */
export const WorkedFormula = memo(function WorkedFormula({ run }: { run: ModelResponse | null }) {
  const lines = useMemo(() => (run ? worked(run) : []), [run]);
  if (lines.length === 0) return null;
  return (
    <section className="worked" aria-labelledby="worked-heading">
      <h2 id="worked-heading">The formula, with this run’s numbers</h2>
      <dl>
        {lines.map((l) => (
          <div key={l.finds}>
            <dt>{l.finds}</dt>
            <dd>
              <p className="formula">{l.formula}</p>
              <p className="formula">
                {l.numbers} = <strong>{l.answer}</strong>
              </p>
              {l.where && <p className="note">{l.where}</p>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
});
