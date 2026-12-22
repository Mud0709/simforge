import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { FoundationsCollisionsLab } from "@/components/FoundationsCollisionsLab";

export const metadata: Metadata = { title: "Momentum and collisions (IB)" };

export default function FoundationsCollisionsPage() {
  return (
    <ModelPage
      title="Momentum, impulse and collisions"
      lead="Where does the energy go in a collision?"
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </>
      }
      about={
        <>
          <p>
            Two bodies collide, or push each other apart in an explosion. Total momentum is the same
            before and after every time. Kinetic energy is only the same when the collision is
            elastic. In 2-D (HL), momentum is conserved in each direction separately. The impulse on
            a body is its change in momentum, which is the area under the force-time graph.
          </p>
          <p>
            Limits: nothing outside pushes on the bodies, so there is no friction. The model works
            out how much kinetic energy is lost, but not what it turns into, and the shape of the
            force-time graph is assumed.
          </p>
        </>
      }
    >
      <FoundationsCollisionsLab />
    </ModelPage>
  );
}
