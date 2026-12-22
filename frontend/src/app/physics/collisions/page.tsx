import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { CollisionsLab } from "@/components/CollisionsLab";

export const metadata: Metadata = { title: "Collisions" };

export default function CollisionsPage() {
  return (
    <ModelPage
      title="Collisions on a line"
      links={
        <>
          <Link href="/physics/collisions/discs">Discs in a box</Link>
          <Link href="/physics/gas">Kinetic gas</Link>
        </>
      }
      lead="Set blocks moving and see what each collision keeps and what it loses."
      about={
        <>
          <p>
            Up to four blocks slide on a frictionless line, with optional walls. Between collisions
            each block moves at a constant velocity, so the motion is exact; each collision time is
            found from the gap and the closing speed, with no time step. The coefficient of
            restitution <i>e</i> sets how much kinetic energy a collision keeps, and every run
            checks that momentum and energy balance.
          </p>
        </>
      }
    >
      <CollisionsLab />
    </ModelPage>
  );
}
