import type { Metadata } from "next";

import { ExperimentLog } from "@/components/ExperimentLog";

export const metadata: Metadata = { title: "Experiments" };

export default function ExperimentsPage() {
  return (
    <>
      <header className="page-header">
        <h1>Experiments</h1>
        <p>
          Your saved runs, newest first. <strong>Open</strong> takes you back to the page with the
          same settings filled in. <strong>Replay</strong> works the run out again and tells you if
          the answer is still the same.
        </p>
      </header>
      <ExperimentLog />
    </>
  );
}
