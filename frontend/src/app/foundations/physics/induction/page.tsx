import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";
import { Maths } from "@/components/Maths";

export const metadata: Metadata = { title: "Induction" };

export default function Page() {
  return (
    <ModelPage
      title="Induction"
      lead="How does motion make a voltage?"
      tag={<>IB Foundations · Physics D.4 HL</>}
      links={<Link href="/foundations/physics/deflection">See the force behind it</Link>}
      about={
        <>
          <p>
            Magnetic flux says how much of a field passes through a circuit, Φ = BA cos θ. When it
            changes, a voltage appears: Faraday’s law, <Maths text="ε = −N × (ΔΦ ÷ Δt)" />. It
            doesn’t matter whether the field, the area or the angle changes. The minus is Lenz’s
            law: the current always acts against the change that causes it. So the rod is held back,
            and somebody has to pull. That work is where the electrical energy comes from.
          </p>
          <p>
            Limits: the field is the same everywhere, something keeps the speed constant, and the
            current’s own field is left out.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.induction" />
    </ModelPage>
  );
}
