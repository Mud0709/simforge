import type { Metadata } from "next";
import Link from "next/link";

import { OrbitsLab } from "@/components/OrbitsLab";

export const metadata: Metadata = { title: "Two-body orbits" };

export default function OrbitsPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>Two-body orbits</h1>
        <p className="pg-lead">
          Two masses pulling on each other with Newton&apos;s law of gravitation. The shape of the
          orbit is fixed by how far apart they start and how fast they move sideways.
        </p>
        <p>
          To see how step-by-step solvers drift from the exact orbit, open the{" "}
          <Link href="/physics/orbits/integrators">long-run integrator comparison</Link>.
        </p>
      </header>
      <OrbitsLab />
    </div>
  );
}
