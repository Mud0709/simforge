import type { Metadata } from "next";
import Link from "next/link";

import { PendulumLab } from "@/components/PendulumLab";
import { ModelPage } from "@/components/ModelPage";
import { Maths } from "@/components/Maths";

export const metadata: Metadata = { title: "Pendulum at any swing" };

export default function PendulumPage() {
  return (
    <ModelPage
      title="Pendulum at any swing"
      lead="Does a bigger swing take longer?"
      links={<Link href="/foundations/physics/shm">Small swings: simple harmonic motion</Link>}
      about={
        <>
          <p>
            A bob on a stiff, light rod is let go from rest. Gravity pulls it back towards the
            bottom with a force that grows with the sine of the angle. The usual formula, T =
            <Maths text="2π√(l ÷ g)" />, swaps the sine for the angle itself, which only works for
            small swings. This page solves the real motion and shows both.
          </p>
          <p>
            Limits: no friction and no air, so it never slows down. The rod can push as well as
            pull, so the bob may start above the pivot. A string would go slack there.
          </p>
        </>
      }
    >
      <PendulumLab />
    </ModelPage>
  );
}
