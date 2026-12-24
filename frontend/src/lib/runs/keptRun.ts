/**
 * What a page needs to come back as it was when the browser reloads it, which a phone may do by
 * itself: the last saved run and the speed. One slot for the tab, for the page it is on. Going to
 * another page empties it, so a page opened from the menu still starts on its defaults.
 */
import type { PageSpeed } from "@/lib/animation/timeline";

const KEY = "simforge.page";

interface Kept {
  /** The page, and the saved run in its address if it was opened on one. */
  at: string;
  run?: string;
  speed?: PageSpeed;
}

const here = () => {
  const run = new URLSearchParams(window.location.search).get("run");
  return window.location.pathname + (run ? `?run=${run}` : "");
};

function read(): Kept | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Kept | null;
    return kept?.at === here() ? kept : null;
  } catch {
    return null; // storage can be blocked: the page then starts on its defaults
  }
}

export function keep(change: Pick<Kept, "run"> | Pick<Kept, "speed">) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...read(), at: here(), ...change }));
  } catch {
    // As above.
  }
}

export const keptRun = () => read()?.run ?? null;
export const keptSpeed = () => read()?.speed ?? null;

export function forgetKept() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // As above.
  }
}

/** Called on arriving at a page: what another page left goes. */
export function forgetOtherPages() {
  if (!read()) forgetKept();
}

/** A run that a page can rebuild from its record alone; the Quant pages also need their data. */
export const canComeBack = (modelId: string) =>
  !modelId.startsWith("quant.") || modelId.startsWith("quant.foundations.");
