import type { Metadata } from "next";
import Link from "next/link";

import { ProjectileLab } from "@/components/ProjectileLab";

export const metadata: Metadata = { title: "Projectile motion" };

export default function ProjectilePage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>Projectile motion</h1>
        <p className="pg-lead">
          Launch a ball and watch where it lands. Friction from the air or water slows it. Set the
          friction to 0 for motion in a vacuum.
        </p>
        <p>
          <Link href="/physics/projectile/quadratic-drag">
            Quadratic drag: friction that grows with the square of the speed (no exact solution) →
          </Link>
        </p>
        <p>
          <Link href="/physics/projectile/integrators">
            Compare fixed-step integrators on this problem →
          </Link>
        </p>
      </header>
      <ProjectileLab />
    </div>
  );
}
