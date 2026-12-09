import type { Metadata } from "next";
import Link from "next/link";

import { IntegratorOrbitsLab } from "@/components/IntegratorOrbitsLab";

export const metadata: Metadata = { title: "Long-run integrator comparison" };

export default function OrbitIntegratorsPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Physics Lab</p>
        <h1>Long-run integrator comparison</h1>
        <p>
          The same orbit is stepped many times with four methods and fixed steps per orbit, and
          every step is compared with the exact orbit of the{" "}
          <Link href="/physics/orbits">two-body page</Link>. Watch Euler&apos;s energy drift grow
          while the symplectic methods stay close; the fitted slopes describe what these runs did
          and are not theorems. Runs that leave the orbit are stopped and say why.
        </p>
      </header>
      <IntegratorOrbitsLab />
    </>
  );
}
