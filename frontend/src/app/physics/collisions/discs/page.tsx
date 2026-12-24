import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { DiscsLab } from "@/components/DiscsLab";

export const metadata: Metadata = { title: "Discs in a box" };

export default function DiscsPage() {
  return (
    <ModelPage
      title="Discs in a box"
      words={["restitution", "eventCap"]}
      lead="What does a collision keep, and what does it lose?"
      links={
        <>
          <Link href="/physics/collisions">Collisions on a line</Link>
          <Link href="/physics/gas">Kinetic gas</Link>
        </>
      }
      about={
        <>
          <p>
            Up to eight smooth discs move in straight lines until they hit each other or a wall. A
            hit pushes only along the line joining the centres. The coefficient of restitution is
            how bouncy the hits are: at 1 no kinetic energy is lost. The time of each hit comes from
            solving a quadratic equation, so there is no time step.
          </p>
          <p>
            Limits: the discs never spin and nothing slows them down between hits. In a long run a
            tiny change at the start can change everything that follows.
          </p>
        </>
      }
    >
      <DiscsLab />
    </ModelPage>
  );
}
