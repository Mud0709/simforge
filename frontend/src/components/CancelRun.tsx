"use client";

import { useEffect, useState } from "react";

import { cancelRuns, useResent, useRunning } from "@/lib/api/running";
import { mayBeAsleep } from "@/lib/api/waking";

/** Most runs answer faster than this, and a button that only flashes by is a distraction. */
const APPEARS_AFTER = 600; // ms
const EXPLAIN_AFTER = 3; // s
const SLOW_AFTER = 30; // s

/** What a run in progress shows beside the run button once it has taken a moment: that it is
 *  working, for how long, why it is slow, and a way to stop it. */
export function CancelRun() {
  const running = useRunning();
  return running ? <Waiting /> : null;
}

function Waiting() {
  const [shown, setShown] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [asleep] = useState(mayBeAsleep); // when the run was asked for
  const resent = useResent();
  useEffect(() => {
    const began = Date.now();
    const timer = setTimeout(() => setShown(true), APPEARS_AFTER);
    const clock = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 250);
    return () => {
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, []);
  if (!shown) return null;
  return (
    <>
      <button type="button" className="secondary cancel-run" onClick={cancelRuns}>
        Cancel run
      </button>
      <div className="run-wait">
        <span className="run-wait-line" aria-hidden="true" />
        {/* Only the sentence is read out, not every second. */}
        <span role="status">{reason(seconds, asleep, resent)}</span>
        <span aria-hidden="true">{seconds}&nbsp;s</span>
      </div>
    </>
  );
}

const RESENT =
  "The connection dropped, so your run was sent again. You don't need to press anything.";

function reason(seconds: number, asleep: boolean, resent: boolean): string {
  if (seconds >= SLOW_AFTER)
    return "This is taking longer than it should. You can keep waiting, or cancel and run it again.";
  if (resent) return RESENT;
  if (seconds < EXPLAIN_AFTER) return "Working it out.";
  if (asleep) return "The server was asleep and is starting up. The next run won't wait for this.";
  return "Still working. The answer appears here when it's ready.";
}
