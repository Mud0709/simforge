import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { FoundationsGravityLab } from "@/components/FoundationsGravityLab";

export const metadata: Metadata = { title: "Gravitational fields and orbits (IB)" };

export default function FoundationsGravityPage() {
  return (
    <ModelPage
      title="Gravitational fields and circular orbits"
      lead="Put a satellite in orbit, or find where two bodies’ pulls cancel."
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </>
      }
      about={
        <>
          <p>
            A satellite, a moon or a planet on a circular orbit: gravity supplies exactly the
            centripetal force, which fixes the orbital speed and the period (Kepler&apos;s third
            law). For HL, the potential, the energy of the orbit and the escape speed. Or put two
            bodies on a line and find where their fields cancel.
          </p>
        </>
      }
    >
      <FoundationsGravityLab />
    </ModelPage>
  );
}
