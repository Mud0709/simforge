import type { Metadata } from "next";

import { PageTransition } from "@/components/PageTransition";
import { ExperimentLog } from "@/components/ExperimentLog";
import { MAX_RUNS, RUNS_IN_BROWSER } from "@/lib/runs/browserRuns";

export const metadata: Metadata = { title: "Experiments" };

export default function ExperimentsPage() {
  return (
    <PageTransition>
      <header className="page-header">
        <h1>Experiments</h1>
        <p>
          Your saved runs, newest first. <strong>Open</strong> takes you back to the page with the
          same settings and the result. <strong>Replay</strong> works the run out again and tells
          you if the answer is still the same.
          {RUNS_IN_BROWSER &&
            ` They're kept in this browser, so nobody else can see them. It holds ${MAX_RUNS}: after that the oldest goes, but runs with a name or a note stay longest.`}
        </p>
      </header>
      <ExperimentLog />
    </PageTransition>
  );
}
