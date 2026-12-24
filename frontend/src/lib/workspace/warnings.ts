/**
 * What a reader must know before trusting the numbers on screen. The full results and the checks
 * are folded away, so anything in them that limits the headline numbers is said beside them too.
 */

import type { ModelResponse, ValidationCheck } from "@/lib/api/client";
import { isModelResponse } from "@/lib/api/models";
import { isKit } from "@/lib/foundations/kit/ids";

const count = (n: number) => (n === 1 ? "1 check" : `${n} checks`);

/** One line when a check failed or could not decide; null when every check passed. */
export function checksWarning(checks: readonly ValidationCheck[] = []): string | null {
  const failed = checks.filter((c) => c.passed === false).length;
  // Informational rows, and statistics that are only observed, have no verdict by design.
  const open = checks.filter(
    (c) => c.passed === null && (c.kind === "numerical_diagnostic" || c.kind === "exact_identity"),
  ).length;
  const parts = [
    failed > 0 && `${count(failed)} failed`,
    open > 0 && `${count(open)} could not give a verdict`,
  ].filter(Boolean);
  return parts.length
    ? `${parts.join(" and ")}: see the checks below before using these numbers.`
    : null;
}

/** A wide file can have a note per column; past this many, the page points to the full list. */
const NOTES_SHOWN = 3;

/** The warnings of one run, most important first. */
export function runWarnings(r: ModelResponse): string[] {
  const out: string[] = [];
  if (
    isModelResponse(r, "physics.collisions.line") ||
    isModelResponse(r, "physics.collisions.discs")
  ) {
    if (r.collapse_flag)
      out.push(
        "This looks like inelastic collapse: the collisions crowd together faster and faster, and the run stops at a limit of the computer's arithmetic, not at a real end.",
      );
    if (r.stopped_reason === "event_cap")
      out.push("The run stopped early, at its limit on the number of collisions.");
    if (r.stopped_reason === "jam_cap")
      out.push("The run stopped early, at its limit of 100 jams.");
    if ("jam_events" in r && r.jam_events > 0)
      out.push(
        `Discs jammed against a wall${r.jam_events > 1 ? ` ${r.jam_events} times` : ""}. A simple rule, not the collisions themselves, stopped them there.`,
      );
  }
  if (isModelResponse(r, "physics.kinetic.gas") && !r.equilibrated)
    out.push("The gas has not settled yet, so no averages were taken.");
  if (isModelResponse(r, "physics.foundations.shm") && r.setup.kind === "pendulum")
    out.push(...r.notes);
  if (isModelResponse(r, "physics.orbits.integrators")) {
    const stopped = r.runs.filter((x) => x.stop_reason !== null).length;
    if (stopped > 0) out.push(`${stopped} of the ${r.runs.length} runs stopped early.`);
  }
  if (isModelResponse(r, "quant.dataset_profile")) {
    const notes = r.columns.flatMap((c) => c.notes.map((n) => `${c.name}: ${n}`));
    out.push(...notes.slice(0, NOTES_SHOWN));
    if (notes.length > NOTES_SHOWN)
      out.push(`${notes.length - NOTES_SHOWN} more under "Things to check" in the full results.`);
  }
  if (isKit(r)) out.push(...r.notes);
  const checks = "checks" in r ? checksWarning(r.checks as ValidationCheck[]) : null;
  if (checks) out.push(checks);
  return out;
}
