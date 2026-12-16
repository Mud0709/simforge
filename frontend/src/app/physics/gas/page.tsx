import type { Metadata } from "next";

import { figtree, fontVar } from "@/app/fonts/looks";
import "@/app/looks/listing.css";
import { GasLab } from "@/components/GasLab";

export const metadata: Metadata = { title: "Kinetic gas" };

/** The gas page's own look, "the listings" (docs/DESIGN.md, "One look per page"). */
export default function GasPage() {
  return (
    <div className="paper-theme look-listing">
      <style>{fontVar("--font-figtree", figtree)}</style>
      <GasLab
        intro={
          <>
            <h1>A gas of hard discs</h1>
            <p>
              Sixty hard discs bounce around a box. Their bounces on the walls make the pressure,
              and their average kinetic energy is the temperature. Hard means they never overlap or
              squash, and smooth means they have no spin or friction when they collide.
            </p>
          </>
        }
      />
    </div>
  );
}
