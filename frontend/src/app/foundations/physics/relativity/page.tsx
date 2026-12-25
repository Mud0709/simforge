import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Relativity" };

export default function Page() {
  return (
    <ModelPage
      title="Relativity"
      lead="Why does a fast traveller age less?"
      tag={<>IB Foundations · Physics A.5 HL</>}
      links={<Link href="/foundations/physics/waves">See how fast other waves are</Link>}
      about={
        <>
          <p>
            Everyone measures the same speed for light, however they move. For that to be true,
            moving clocks must run slow and moving lengths must shrink, both by the Lorentz factor
            γ. On Earth’s clocks the ship takes 10 years for 8 light years. On board only 6 years
            pass, because there the way is only 4.8 light years long. Muons show that this is real:
            they form high up in the atmosphere, live for about 2 µs, and still reach the ground.
          </p>
          <p>
            Limits: both observers move at a constant velocity. Turning round, speeding up and
            gravity need more than this model.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.relativity" />
    </ModelPage>
  );
}
