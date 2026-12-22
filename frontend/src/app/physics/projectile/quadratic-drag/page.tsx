import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { QuadraticDragLab } from "@/components/QuadraticDragLab";

export const metadata: Metadata = { title: "Projectile motion with quadratic drag" };

export default function QuadraticDragPage() {
  return (
    <ModelPage
      title="Projectile motion with quadratic drag"
      lead="Throw a ball through real air and compare it with the same throw in a vacuum."
      links={
        <>
          <Link href="/physics/projectile/quadratic-drag/best-angle">
            Find the best launch angle in real air
          </Link>
          <Link href="/physics/projectile">
            Projectile motion with linear drag (exact solution)
          </Link>
        </>
      }
      about={
        <>
          <p>
            A point mass under uniform gravity with drag force <i>F</i> = −<i>c</i>|<b>v</b>|
            <b>v</b>, the drag a thrown ball really feels. Unlike linear drag, this case has no
            exact solution for a 2-D flight, so the solver is checked in other ways: the exact
            vertical flight, the drag-free limit, the terminal speed, the energy balance and a
            conserved quantity of the motion. Set <i>c</i> = 0 for motion in a vacuum.
          </p>
        </>
      }
    >
      <QuadraticDragLab />
    </ModelPage>
  );
}
