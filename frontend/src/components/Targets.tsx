"use client";

import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";

import type { ModelResponse } from "@/lib/api/client";
import { isStartingRun } from "@/lib/starting/starting";
import { useOpenedRun } from "@/lib/runs/openedRun";
import { type Target, type Verdict, flagOf, judge, targetPath, targetsFor } from "@/lib/targets";
import { CopyLink } from "./CopyLink";

/** Where the picture plants a flag, in metres; null when the target on screen has none. */
const Flag = createContext<number | null>(null);
export const useFlag = () => useContext(Flag);

interface Tries {
  target: string;
  /** The last run counted, how many there were, and the try that hit it. */
  run: string | null;
  count: number;
  hitOn: number | null;
}

/**
 * The target a page has on show. The first run after a target is chosen is try 1; the run that was
 * already there is not a try, and nor is one that a lesson makes. `shown` is null while the settings
 * have moved on from the run.
 */
export function useTargets(
  shown: ModelResponse | null,
  run: ModelResponse | null,
  learning: boolean,
) {
  const reopened = useOpenedRun() !== null;
  const targets = useMemo(() => (run ? targetsFor(run) : []), [run]);
  const [chosen, setChosen] = useState<string | null>(null);
  const target = targets.find((t) => t.id === chosen) ?? targets[0] ?? null;
  const [tries, setTries] = useState<Tries | null>(null);
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("target");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address exists only in the browser
    if (asked) setChosen(asked);
  }, []);

  const runId = run?.metadata.run_id ?? null;
  const verdict = useMemo(() => (target && run ? judge(target, run) : null), [target, run]);
  // React's "adjust state while rendering" pattern: no frame shows the old count.
  if (target && tries?.target !== target.id) {
    // With no run on the page before this one, it is the reader's own and counts.
    const counts = tries === null && !isStartingRun(run) && !reopened && !learning;
    const hitOn = counts && verdict?.hit ? 1 : null;
    setTries({ target: target.id, run: runId, count: counts ? 1 : 0, hitOn });
  } else if (tries && target && runId !== tries.run) {
    const counts = tries.hitOn === null && !isStartingRun(run) && !learning;
    const count = tries.count + (counts ? 1 : 0);
    const hitOn = tries.hitOn ?? (counts && verdict?.hit ? count : null);
    setTries({ ...tries, run: runId, count, hitOn });
  }
  return {
    target,
    targets,
    choose: setChosen,
    tries: tries?.count ?? 0,
    hitOn: tries?.hitOn ?? null,
    verdict: shown && tries && tries.count > 0 ? verdict : null,
  };
}

export type TargetsOnPage = ReturnType<typeof useTargets>;

export function FlagProvider({ target, children }: { target: Target | null; children: ReactNode }) {
  return <Flag.Provider value={flagOf(target)}>{children}</Flag.Provider>;
}

const outcome = (verdict: Verdict | null, tries: number, hitOn: number | null) => {
  if (!verdict) return tries === 0 ? "Change the settings and run. Each run is one try." : "";
  if (!verdict.hit) return `${verdict.says} ${tries === 1 ? "1 try" : `${tries} tries`} so far.`;
  return hitOn === 1 ? "You hit it on your first try." : `You hit it on try ${hitOn}.`;
};

/** One target at a time, what the last run did about it, and a link that sets it for someone else. */
export function TargetCard({ on }: { on: TargetsOnPage }) {
  const { target, targets, verdict, tries, hitOn } = on;
  if (!target) return null;
  const n = targets.indexOf(target);
  // After a hit, a later run that misses doesn't take it back.
  const text =
    verdict && !verdict.hit && hitOn !== null
      ? `${verdict.says} You hit it earlier, on try ${hitOn}.`
      : outcome(verdict, tries, hitOn);
  return (
    <section className="target" aria-labelledby="target-heading">
      <div className="target-text">
        <h2 id="target-heading">
          Target {n + 1} of {targets.length}
        </h2>
        <p>{target.say}</p>
        <p className={verdict?.hit ? "target-says target-hit" : "target-says"} aria-live="polite">
          {text}
        </p>
      </div>
      <div className="target-actions">
        {targets.length > 1 && (
          <button
            type="button"
            className="secondary"
            onClick={() => on.choose(targets[(n + 1) % targets.length]!.id)}
          >
            {verdict?.hit ? "Next target" : "Another target"}
          </button>
        )}
        <CopyLink path={targetPath(target)} label="Send this target to a friend" />
      </div>
    </section>
  );
}
