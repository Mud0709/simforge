import type { Metadata } from "next";
import Link from "next/link";

import { figtree, fontVar } from "@/app/fonts/looks";
import "@/app/looks/listing.css";
import { ProjectileLab } from "@/components/ProjectileLab";

export const metadata: Metadata = { title: "Projectile motion" };

/** The projectile page in the base theme, with the daylight picture (docs/DESIGN.md, section 10). */
export default function ProjectilePage() {
  return (
    <div className="paper-theme look-listing">
      <style>{fontVar("--font-figtree", figtree)}</style>
      <ProjectileLab
        intro={
          <>
            <h1>Projectile motion</h1>
            <p>
              Launch a ball and watch where it lands. Air resistance slows it down. Set it to 0 for
              motion in a vacuum.
            </p>
            <p className="lst-link">
              <Link href="/physics/projectile/quadratic-drag">
                Quadratic drag: air resistance that grows with the square of the speed (no exact
                solution)
              </Link>
              <Link href="/physics/projectile/integrators">
                Compare fixed-step integrators on this problem
              </Link>
            </p>
          </>
        }
      />
    </div>
  );
}
