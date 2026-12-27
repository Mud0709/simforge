"use client";

import { createContext, Fragment, type ReactNode, useContext, useState } from "react";

import { useQuantData } from "@/lib/quant/dataset";
import { forgetKept } from "@/lib/runs/keptRun";
import { pressRun } from "./Lesson";

const Reset = createContext<(() => void) | null>(null);

/**
 * A simulator that can go back to how its page opens: its settings live in its own state, so a
 * new copy of it has the starting ones. The saved run it was opened on or came back with goes too.
 */
export function StartAgain({ children }: { children: ReactNode }) {
  const [copy, setCopy] = useState(0);
  const { setReopened, editsRef } = useQuantData();
  const reset = () => {
    forgetKept();
    // The run or the settings in the address go; a target someone sent stays.
    const url = new URL(window.location.href);
    url.searchParams.delete("run");
    url.searchParams.delete("setup");
    window.history.replaceState(window.history.state, "", url);
    forgetKept();
    editsRef.current = null;
    setReopened(null);
    setCopy((n) => n + 1);
  };
  return (
    <Reset.Provider value={reset}>
      <Fragment key={copy}>{children}</Fragment>
    </Reset.Provider>
  );
}

/** Under the settings: run them without going back up to the picture, or start over. */
export function SettingsFoot({ running }: { running: boolean }) {
  const reset = useContext(Reset);
  return (
    <div className="settings-foot">
      <button type="button" className="settings-run" disabled={running} onClick={pressRun}>
        See the result
      </button>
      {reset && (
        <button type="button" className="link" disabled={running} onClick={reset}>
          Reset the settings
        </button>
      )}
    </div>
  );
}
