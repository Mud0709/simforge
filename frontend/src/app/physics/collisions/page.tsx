import type { Metadata } from "next";
import Link from "next/link";

import { CollisionsLab } from "@/components/CollisionsLab";

export const metadata: Metadata = { title: "Collisions" };

export default function CollisionsPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>Collisions</h1>
        <p className="pg-lead">
          Two blocks collide on a line. Momentum is conserved every time; what happens to the
          kinetic energy depends on the coefficient of restitution <i>e</i>.
        </p>
        <p>
          For many discs at once, with pressure, temperature and the spread of speeds, see the{" "}
          <Link href="/physics/gas">kinetic gas</Link>.
        </p>
      </header>
      <CollisionsLab />
    </div>
  );
}
