import type { Metadata } from "next";
import Link from "next/link";

import { FoundationsGravityLab } from "@/components/FoundationsGravityLab";

export const metadata: Metadata = { title: "Gravitational fields and orbits (IB)" };

export default function FoundationsGravityPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </p>
        <h1>Gravitational fields and circular orbits</h1>
        <p>
          A satellite, a moon or a planet on a circular orbit: gravity supplies exactly the
          centripetal force, which fixes the orbital speed and the period (Kepler&apos;s third law).
          For HL, the potential, the energy of the orbit and the escape speed. Or put two bodies on
          a line and find where their fields cancel.
        </p>
      </header>
      <FoundationsGravityLab />
    </>
  );
}
