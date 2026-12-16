import type { Metadata } from "next";
import Link from "next/link";

import { figtree, fontVar } from "@/app/fonts/looks";
import "@/app/looks/listing.css";
import { CollisionsLab } from "@/components/CollisionsLab";

export const metadata: Metadata = { title: "Collisions" };

/** The collisions page in the base theme, with the air-track picture (docs/DESIGN.md, section 10). */
export default function CollisionsPage() {
  return (
    <div className="paper-theme look-listing">
      <style>{fontVar("--font-figtree", figtree)}</style>
      <CollisionsLab
        intro={
          <>
            <h1>Collisions</h1>
            <p>
              Two gliders collide on a line. Momentum is conserved every time; what happens to the
              kinetic energy depends on the coefficient of restitution <i>e</i>.
            </p>
            <p className="lst-link">
              For many discs at once, with pressure, temperature and the spread of speeds, see the{" "}
              <Link href="/physics/gas">kinetic gas</Link>.
            </p>
          </>
        }
      />
    </div>
  );
}
