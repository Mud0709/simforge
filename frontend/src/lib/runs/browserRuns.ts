/**
 * Saved runs kept in this browser, for a server that stores none (the public site, which has
 * no accounts). A server that keeps its own log never sends runs here to store.
 */
import type { Lab, LoggedRun, RunLabels } from "@/lib/api/client";

/** Set in next.config.ts: whether this build reads saved runs from the browser. */
export const RUNS_IN_BROWSER = process.env.NEXT_PUBLIC_RUN_STORAGE === "browser";

export const RUNS_KEY = "simforge.runs.v1";
/** The oldest runs without a name or a note go first. A run is a few kilobytes, and browsers allow about 5 MB. */
export const MAX_RUNS = 200;

/**
 * What is stored. `text` is the server's JSON, sent back unchanged for a rerun: parsing and
 * writing it again would turn 1.0 into 1, and the inputs would no longer match their hash.
 */
interface Entry {
  text: string;
  name: string | null;
  note: string | null;
}

export interface KeptRun {
  text: string;
  run: LoggedRun;
}

function open(entry: unknown): (Entry & KeptRun) | null {
  try {
    const { text, name, note } = entry as Entry;
    const run = JSON.parse(text) as LoggedRun;
    if (typeof run.run_id !== "string" || typeof run.model_id !== "string") return null;
    if (typeof run.inputs !== "object" || run.inputs === null) return null;
    return { text, name, note, run: { ...run, name, note } };
  } catch {
    return null; // damaged: skipped, the others still show
  }
}

function read(): (Entry & KeptRun)[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RUNS_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.map(open).filter((e) => e !== null) : [];
  } catch {
    return []; // storage is blocked, or its text was damaged
  }
}

/** Throws if the browser refuses (private window, storage full). */
function write(entries: Entry[]) {
  localStorage.setItem(
    RUNS_KEY,
    JSON.stringify(entries.map(({ text, name, note }) => ({ text, name, note }))),
  );
}

/** Without the oldest `n` runs, taking those that nobody named or wrote a note on first. */
function dropOldest<E extends Entry>(runs: E[], n: number): E[] {
  const oldest = runs.map((_, i) => i).reverse();
  const plain = oldest.filter((i) => !runs[i]!.name && !runs[i]!.note);
  const named = oldest.filter((i) => runs[i]!.name || runs[i]!.note);
  const gone = new Set([...plain, ...named].slice(0, Math.max(0, n)));
  return runs.filter((_, i) => !gone.has(i));
}

/** Keep a run, newest first. False if the browser refused. */
export function keepRun(text: string): boolean {
  const added = open({ text, name: null, note: null });
  if (!added) return false;
  let kept = read();
  kept = dropOldest(kept, kept.length + 1 - MAX_RUNS);
  while (true) {
    try {
      write([added, ...kept]);
      return true;
    } catch {
      if (kept.length === 0) return false;
      kept = dropOldest(kept, Math.ceil(kept.length / 2)); // full: give up half and try again
    }
  }
}

export function findRun(runId: string): KeptRun | null {
  return read().find((e) => e.run.run_id === runId) ?? null;
}

export function listRuns({
  lab,
  limit = 50,
  offset = 0,
}: { lab?: Lab; limit?: number; offset?: number } = {}): LoggedRun[] {
  return read()
    .map((e) => e.run)
    .filter((r) => !lab || r.lab === lab)
    .slice(offset, offset + limit);
}

/** Same rule as the server: an omitted label is kept, "" or null clears it. Null: not saved. */
export function labelRun(runId: string, labels: RunLabels): LoggedRun | null {
  const entries = read();
  const entry = entries.find((e) => e.run.run_id === runId);
  if (!entry) return null;
  if (labels.name !== undefined) entry.name = labels.name || null;
  if (labels.note !== undefined) entry.note = labels.note || null;
  try {
    write(entries);
  } catch {
    return null;
  }
  return { ...entry.run, name: entry.name, note: entry.note };
}

/** Remove a run for good. False if it isn't here, or the browser refused. */
export function removeRun(runId: string): boolean {
  const entries = read();
  const left = entries.filter((e) => e.run.run_id !== runId);
  if (left.length === entries.length) return false;
  try {
    write(left);
    return true;
  } catch {
    return false;
  }
}

/** The versioned export file GET /experiments/{id}/export would send, as a link. */
export function exportLink(run: LoggedRun): string {
  const file = { export_version: 1, exported_at: new Date().toISOString(), record: run };
  return `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(file, null, 2))}`;
}
