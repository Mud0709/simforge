import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Rotation" };

export default function Page() {
  return (
    <ModelPage
      title="Rotation"
      lead="What rolls down a slope the fastest?"
      tag={<>IB Foundations · Physics A.4 HL</>}
      links={<Link href="/foundations/physics/slope">See a box slide instead</Link>}
      about={
        <>
          <p>
            A force turns a body more strongly the farther from the axis it acts: torque τ = Fr sin
            θ. How hard the body is to turn depends on where its mass sits. Mass far from the axis
            counts more, I = Σmr². On a slope a hoop has to put half of its energy into turning, a
            solid ball only two sevenths, so the ball arrives first. Without a torque from outside,
            the angular momentum Iω can’t change. So when clay lands on a turning wheel, I grows and
            ω falls.
          </p>
          <p>
            Limits: the bodies are rigid, rolling itself costs no energy, and static and dynamic
            friction are the same.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.rotation" />
    </ModelPage>
  );
}
