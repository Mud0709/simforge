import type { Metadata } from "next";
import Link from "next/link";

import { figtree, fontVar } from "@/app/fonts/looks";
import "@/app/looks/listing.css";
import { OrbitsLab } from "@/components/OrbitsLab";

export const metadata: Metadata = { title: "Two-body orbits" };

/** The orbits page, in the base theme with the picture split (docs/DESIGN.md). */
export default function OrbitsPage() {
  return (
    <div className="paper-theme look-listing">
      <style>{fontVar("--font-figtree", figtree)}</style>
      <OrbitsLab
        intro={
          <>
            <h1>Two-body orbits</h1>
            <p>
              A planet goes round a star as heavy as the Sun. The only force is the star&apos;s
              gravity, F = GMm/r². You choose how far from the star the planet starts and how fast
              it moves sideways. The planet&apos;s mass is tiny next to the star&apos;s, so the star
              barely moves.
            </p>
            <p className="lst-link">
              Numerical methods that approximate the orbit in small time steps slowly drift away
              from the exact path. See the{" "}
              <Link href="/physics/orbits/integrators">long-run integrator comparison</Link>.
            </p>
          </>
        }
      />
    </div>
  );
}
