import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { CollisionsLab } from "@/components/CollisionsLab";

export const metadata: Metadata = { title: "Collisions" };

export default function CollisionsPage() {
  return (
    <>
      <PageHeader
        title="Collisions on a line and discs in a box"
        lead="Set blocks or discs moving and see what each collision keeps and what it loses."
      >
        <p>
          Up to four blocks slide on a frictionless line, with optional walls. Between collisions
          each block moves at a constant velocity, so the motion is exact; each collision time is
          found from the gap and the closing speed, with no time step. The coefficient of
          restitution <i>e</i> sets how much kinetic energy a collision keeps, and every run checks
          that momentum and energy balance. The second view puts up to eight smooth discs in a box:
          a collision pushes only along the line joining the centres, and each collision time is the
          root of a quadratic. For many discs at once, with pressure, temperature and the spread of
          speeds, see the <Link href="/physics/gas">kinetic gas</Link>.
        </p>
      </PageHeader>
      <CollisionsLab />
    </>
  );
}
