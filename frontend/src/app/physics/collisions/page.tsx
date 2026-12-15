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
          Blocks that bounce, stick or crash into each other. The rules are conservation of
          momentum, and the coefficient of restitution <i>e</i>, which sets how much kinetic energy
          survives.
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
