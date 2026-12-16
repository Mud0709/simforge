import type { Metadata } from "next";
import Link from "next/link";

import { fontVar, interTight } from "@/app/fonts/looks";
import "@/app/looks/sky.css";
import { ProjectileLab } from "@/components/ProjectileLab";

export const metadata: Metadata = { title: "Projectile motion" };

/** The projectile page's own look, "open sky" (docs/DESIGN.md, "One look per page"). */
export default function ProjectilePage() {
  return (
    <div className="paper-theme look-sky">
      <style>{fontVar("--font-grotesk", interTight)}</style>
      <ProjectileLab
        intro={
          <>
            <h1>
              <span className="sky-word">Projectile</span> <span className="sky-tag">motion</span>
            </h1>
            <div className="sky-side">
              <p className="sky-lede">
                Launch a ball and watch where it lands. Air resistance slows it down. Set it to 0
                for motion in a vacuum.
              </p>
              <p className="sky-links">
                <Link href="/physics/projectile/quadratic-drag">
                  Quadratic drag: air resistance that grows with the square of the speed (no exact
                  solution)
                </Link>
                <Link href="/physics/projectile/integrators">
                  Compare fixed-step integrators on this problem
                </Link>
              </p>
            </div>
          </>
        }
      />
    </div>
  );
}
