import { RUNS_IN_BROWSER } from "@/lib/runs/browserRuns";

/**
 * The public site's server is switched off after a few quiet minutes, and the next request waits
 * while it loads Python and the models it needs. So a model's page asks for its own models as soon
 * as it opens, and they load while the visitor is still reading. A server of your own never sleeps:
 * there all of this does nothing.
 */
const QUIET = 4 * 60_000; // ms without an answer after which it may have been switched off
const LONGEST_WAIT = 6_000; // ms that a run waits for a start already under way

const HAS_MODELS = "^/(physics|economy|quant|foundations)(/|$)";
const READY = "/api/v1/health?page=";

/**
 * Runs with the page's text, before the rest of the code has arrived: on a phone that
 * can take seconds, and the server starts meanwhile.
 */
export const WAKE_SCRIPT = RUNS_IN_BROWSER
  ? `
if (new RegExp("${HAS_MODELS}").test(location.pathname)) window.simforgeWake = {
  page: location.pathname,
  answer: fetch("${READY}" + encodeURIComponent(location.pathname), { cache: "no-store" })
    .then((res) => res.ok, () => false),
};`
  : "";

type WakeWindow = Window & {
  simforgeWake?: { page: string; answer: Promise<boolean> };
};

let answered = -Infinity;
/** The pages whose models it has been asked to load since it last started. */
const pages = new Set<string>();
let starting: Promise<unknown> | null = null;

/** The server has just answered something, so it is awake. */
export function noteAnswer() {
  answered = Date.now();
}

export const mayBeAsleep = () => RUNS_IN_BROWSER && Date.now() - answered > QUIET;

/** Have the server ready for a page. Nobody waits for this, so a failure is not shown. */
export function wakeServer(page: string) {
  if (!RUNS_IN_BROWSER || !new RegExp(HAS_MODELS).test(page)) return;
  if (starting) {
    if (!pages.has(page)) void starting.then(() => wakeServer(page)); // one start at a time
    return;
  }
  if (mayBeAsleep()) pages.clear();
  if (pages.has(page)) return;
  pages.add(page);
  const w = window as WakeWindow;
  const early = w.simforgeWake?.page === page ? w.simforgeWake.answer : null;
  delete w.simforgeWake;
  const answer =
    early ??
    fetch(READY + encodeURIComponent(page), { cache: "no-store" }).then(
      (res) => res.ok,
      () => false,
    );
  starting = answer.then((ok) => {
    if (ok) noteAnswer();
    else pages.delete(page);
    starting = null;
  });
}

/**
 * A start that is under way, for a run to wait for. Sent during it, the run can be given to a
 * second server, which then has to start from nothing.
 */
export function serverStarting(signal: AbortSignal): Promise<unknown> | null {
  if (!starting || !mayBeAsleep()) return null;
  return Promise.race([
    starting,
    new Promise((resolve) => {
      setTimeout(resolve, LONGEST_WAIT);
      signal.addEventListener("abort", resolve);
    }),
  ]);
}
