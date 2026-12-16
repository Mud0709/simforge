import type { Metadata } from "next";
import Link from "next/link";

import { cormorant, fontVar } from "@/app/fonts/looks";
import "@/app/looks/shop.css";
import { CollisionsLab } from "@/components/CollisionsLab";

export const metadata: Metadata = { title: "Collisions" };

/** The collisions page's own look, "the workshop" (docs/DESIGN.md, "One look per page"). */
export default function CollisionsPage() {
  return (
    <div className="paper-theme look-shop">
      <style>{fontVar("--font-garamond", cormorant)}</style>
      <CollisionsLab
        intro={
          <>
            <h1>Collisions</h1>
            <p className="shop-quote">
              Two blocks collide on a line. Momentum is conserved every time; what happens to the
              kinetic energy depends on the coefficient of restitution <i>e</i>.
            </p>
            <p className="shop-link">
              For many discs at once, with pressure, temperature and the spread of speeds, see the{" "}
              <Link href="/physics/gas">kinetic gas</Link>.
            </p>
          </>
        }
      />
    </div>
  );
}
