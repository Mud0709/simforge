import { RUNS_IN_BROWSER } from "@/lib/runs/browserRuns";

/**
 * The public site's server is switched off after a few quiet minutes, and the next request waits
 * while it loads Python and its libraries. So a model's page asks for it as soon as it opens, and
 * it starts while the visitor is still reading. A server of your own never sleeps: there
 * all of this does nothing.
 */
const QUIET = 4 * 60_000; // ms without an answer after which it may have been switched off
const ASK_AGAIN = 30_000; // ms

let answered = -Infinity;
let asked = -Infinity;

/** The server has just answered something, so it is awake. */
export function noteAnswer() {
  answered = Date.now();
}

export const mayBeAsleep = () => RUNS_IN_BROWSER && Date.now() - answered > QUIET;

/** Start the server if it may be asleep. Nobody waits for this, so a failure is not shown. */
export function wakeServer() {
  if (!mayBeAsleep() || Date.now() - asked < ASK_AGAIN) return;
  asked = Date.now();
  fetch("/api/v1/health", { cache: "no-store" }).then(
    (res) => res.ok && noteAnswer(),
    () => {},
  );
}
