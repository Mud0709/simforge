import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { DiscsLab } from "@/components/DiscsLab";

export const metadata: Metadata = { title: "Discs in a box" };

export default function DiscsPage() {
  return (
    <ModelPage
      title="Discs in a box"
      lead="Set discs moving in a box and watch each collision share out momentum and energy."
      links={
        <>
          <Link href="/physics/collisions">Collisions on a line</Link>
          <Link href="/physics/gas">Kinetic gas</Link>
        </>
      }
      about={
        <>
          <p>
            Up to eight smooth discs move at constant velocity between collisions, so the motion is
            exact. A collision pushes only along the line joining the centres, and each collision
            time is the root of a quadratic, with no time step. The coefficient of restitution sets
            how much kinetic energy a collision keeps, and every run checks that momentum and energy
            balance.
          </p>
        </>
      }
    >
      <DiscsLab />
    </ModelPage>
  );
}
