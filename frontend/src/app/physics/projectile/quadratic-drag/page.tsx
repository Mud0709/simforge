import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { QuadraticDragLab } from "@/components/QuadraticDragLab";

export const metadata: Metadata = { title: "Projectile motion with quadratic drag" };

export default function QuadraticDragPage() {
  return (
    <ModelPage
      title="Projectile motion with quadratic drag"
      lead="How much does real air shorten a throw?"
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
            <b>v</b>, which is close to what a thrown ball feels. This case has no exact solution
            for a 2-D flight, so the solver is checked in other ways: the exact vertical flight, the
            flight with no air, the terminal speed, the energy balance and a conserved quantity of
            the motion. Set <i>c</i> = 0 to take the air away.
          </p>
          <p>
            Limits: the wind blows steadily along the ground, there is no spin or lift, and the drag
            constant stays the same at every speed. The air is as thick at the top of the flight as
            at the ground.
          </p>
        </>
      }
    >
      <QuadraticDragLab />
    </ModelPage>
  );
}
