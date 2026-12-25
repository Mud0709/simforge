import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Greenhouse effect" };

export default function Page() {
  return (
    <ModelPage
      title="Greenhouse effect"
      lead="What keeps Earth warmer than sunlight alone?"
      tag={<>IB Foundations · Physics B.2</>}
      links={<Link href="/foundations/physics/heating">See what heat does to ice and water</Link>}
      about={
        <>
          <p>
            Sunlight warms the ground, and the ground sends out infrared. The temperature settles
            where both are equal. Greenhouse gases let the sunlight in but absorb much of the
            infrared and send half of it back, so the ground has to be warmer before the balance is
            right again. Without them Earth would average about −19 °C.
          </p>
          <p>
            Limits: one layer of atmosphere and one temperature for the whole planet. Clouds, winds
            and melting ice are left out, so this explains the effect but doesn’t predict the
            climate.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.greenhouse" />
    </ModelPage>
  );
}
