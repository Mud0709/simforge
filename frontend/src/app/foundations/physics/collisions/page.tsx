import type { Metadata } from "next";
import Link from "next/link";

import { FoundationsCollisionsLab } from "@/components/FoundationsCollisionsLab";

export const metadata: Metadata = { title: "Momentum and collisions (IB)" };

export default function FoundationsCollisionsPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </p>
        <h1>Momentum, impulse and collisions</h1>
        <p>
          Two bodies collide, or push apart in an explosion. Momentum is conserved in every case;
          kinetic energy is kept only when the collision is elastic. In 2-D (HL), momentum is
          conserved in each component separately. The impulse on each body is the change in its
          momentum, which is the area under the force-time graph.
        </p>
      </header>
      <FoundationsCollisionsLab />
    </>
  );
}
