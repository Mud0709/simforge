"use client";

import { useEffect, useState } from "react";

import { cancelRuns, useRunning } from "@/lib/api/running";

/** Most runs answer faster than this, and a button that only flashes by is a distraction. */
const APPEARS_AFTER = 600; // ms

/** Stops the run in progress. Beside the run button, once a run has taken a moment. */
export function CancelRun() {
  const running = useRunning();
  return running ? <CancelButton /> : null;
}

function CancelButton() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), APPEARS_AFTER);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <button type="button" className="secondary cancel-run" onClick={cancelRuns}>
      Cancel run
    </button>
  );
}
