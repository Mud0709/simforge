import type { Metadata } from "next";
import Link from "next/link";

import { ProjectileLab } from "@/components/ProjectileLab";

export const metadata: Metadata = { title: "Projectile motion" };

export default function ProjectilePage() {
  return (
    <div className="paper-theme paper-wide">
      <header className="strobe-titlebar">
        <h1>Projectile motion</h1>
        <p className="strobe-model">
          A ball thrown through air that pushes back in proportion to its speed, <var>F</var> = −
          <var>bv</var>. Set <var>b</var> to 0 for a vacuum.
        </p>
        <p className="strobe-related">
          Next: <Link href="/physics/projectile/quadratic-drag">quadratic drag</Link>, or{" "}
          <Link href="/physics/projectile/integrators">
            compare fixed-step integrators on this throw
          </Link>
        </p>
      </header>
      <ProjectileLab />
    </div>
  );
}
