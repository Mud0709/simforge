/**
 * What a page needs to come back as it was when the browser reloads it, which a phone may do by
 * itself, or when someone presses Back: the last saved run and the speed. The tab keeps one slot
 * for each of its last pages. Following a link empties the slot of the page it opens, so a page
 * opened from the menu still starts on its defaults.
 */
import type { PageSpeed } from "@/lib/animation/timeline";

const KEY = "simforge.page";
/** Pages remembered, newest first: further back than anyone presses Back. */
const PAGES = 12;

interface Kept {
  /** The page, and the saved run or the settings in its address if it was opened on one. */
  at: string;
  run?: string;
  speed?: PageSpeed;
}

const here = () => {
  const asked = new URLSearchParams(window.location.search);
  const run = asked.get("run");
  // A link with settings in it is a page of its own: what an earlier link left is not brought back.
  const setup = asked.get("setup");
  return window.location.pathname + (run ? `?run=${run}` : setup ? `?setup=${setup}` : "");
};

function all(): Kept[] {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(kept) ? (kept as Kept[]) : [];
  } catch {
    return []; // storage can be blocked: every page then starts on its defaults
  }
}

function write(pages: Kept[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(pages.slice(0, PAGES)));
  } catch {
    // As above.
  }
}

const read = () => all().find((k) => k.at === here()) ?? null;
const others = () => all().filter((k) => k.at !== here());

export function keep(change: Pick<Kept, "run"> | Pick<Kept, "speed">) {
  write([{ ...read(), at: here(), ...change }, ...others()]);
}

export const keptRun = () => read()?.run ?? null;
export const keptSpeed = () => read()?.speed ?? null;

export const forgetKept = () => write(others());

// A page the browser loads itself was reloaded or typed in, and is brought back if it was here.
let returning = true;
let shown: string | null = null;
if (typeof window !== "undefined")
  window.addEventListener("popstate", () => {
    // Back to another part of the same page isn't an arrival.
    if (window.location.pathname !== shown) returning = true;
  });

/**
 * Called on arriving at a page. By Back or Forward, or by a reload, it comes back as it was left;
 * by a link it starts afresh.
 */
export function arrive() {
  if (!returning) forgetKept();
  returning = false;
  shown = window.location.pathname;
}

/** Runs a page rebuilds from their record alone. Most Quant Lab pages also need their table. */
export const canComeBack = (modelId: string) =>
  !modelId.startsWith("quant.") || modelId.startsWith("quant.foundations.");
