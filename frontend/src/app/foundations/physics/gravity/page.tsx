import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { FoundationsGravityLab } from "@/components/FoundationsGravityLab";

export const metadata: Metadata = { title: "Gravitational fields and orbits (IB)" };

export default function FoundationsGravityPage() {
  return (
    <ModelPage
      title="Gravitational fields and circular orbits"
      lead="How does gravity change with distance?"
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </>
      }
      about={
        <>
          <p>
            On a circular orbit, gravity provides exactly the centripetal force, and that fixes the
            period (Kepler&apos;s third law). For HL, you also get the orbital speed, the potential,
            the energy of the orbit and the escape speed. Or put two bodies on a line and find where
            their fields cancel.
          </p>
          <p>
            Limits: orbits are perfect circles, there is no atmosphere, and the central body stays
            still. Bodies count as point masses, so the field inside one is not worked out.
          </p>
        </>
      }
    >
      <FoundationsGravityLab />
    </ModelPage>
  );
}
