import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { FoundationsCollisionsLab } from "@/components/FoundationsCollisionsLab";

export const metadata: Metadata = { title: "Momentum and collisions (IB)" };

export default function FoundationsCollisionsPage() {
  return (
    <ModelPage
      title="Momentum, impulse and collisions"
      lead="Crash two carts together, or push them apart, and follow the momentum."
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </>
      }
      about={
        <>
          <p>
            Two bodies collide, or push apart in an explosion. Momentum is conserved in every case;
            kinetic energy is kept only when the collision is elastic. In 2-D (HL), momentum is
            conserved in each component separately. The impulse on each body is the change in its
            momentum, which is the area under the force-time graph.
          </p>
        </>
      }
    >
      <FoundationsCollisionsLab />
    </ModelPage>
  );
}
