import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { ProjectileLab } from "@/components/ProjectileLab";

export const metadata: Metadata = { title: "Projectile motion" };

export default function ProjectilePage() {
  return (
    <ModelPage
      title="Projectile motion with linear drag"
      words={["dragB"]}
      lead="What makes a throw go further?"
      links={
        <>
          <Link href="/physics/projectile/best-angle">Find the best launch angle</Link>
          <Link href="/physics/projectile/quadratic-drag">
            Projectile motion with quadratic drag (no exact solution)
          </Link>
          <Link href="/physics/projectile/integrators">
            Compare fixed-step integrators on this problem
          </Link>
        </>
      }
      about={
        <>
          <p>
            A point mass under uniform gravity with drag force <i>F</i> = −<i>b</i>
            <b>v</b>. This case has an exact solution, so the numerical solver can be checked
            against it. Set <i>b</i> = 0 for motion in a vacuum. A steady wind can blow with the
            throw or against it; drag then acts on the speed through the air.
          </p>
          <p>
            Limits: this kind of drag suits small, slow objects. For a real ball the drag grows with
            the square of its speed, which is the quadratic drag page.
          </p>
        </>
      }
    >
      <ProjectileLab />
    </ModelPage>
  );
}
