import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { FoundationsShmLab } from "@/components/FoundationsShmLab";

export const metadata: Metadata = { title: "Simple harmonic motion (IB)" };

export default function FoundationsShmPage() {
  return (
    <ModelPage
      title="Simple harmonic motion"
      lead="What sets the period?"
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </>
      }
      links={<Link href="/physics/pendulum">Swing a pendulum as far as you like</Link>}
      about={
        <>
          <p>
            In simple harmonic motion the acceleration always points back to the middle and grows
            with the distance from it: a = −ω²x. The period is the time for one full oscillation.
            For HL, you can also set the phase angle and see kinetic energy turn into potential
            energy and back.
          </p>
          <p>
            Limits: there is no friction or air resistance, so the motion never dies down. The
            pendulum&apos;s graphs use the small-angle approximation, and its exact period is listed
            so you can see how far out that is.
          </p>
        </>
      }
    >
      <FoundationsShmLab />
    </ModelPage>
  );
}
