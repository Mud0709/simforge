import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Charge between two plates" };

export default function Page() {
  return (
    <ModelPage
      title="Charge between two plates"
      lead="Will the particle get through?"
      tag={<>IB Foundations · Physics D.3</>}
      links={
        <Link href="/physics/charged-particle">Follow a charge in a magnetic field for longer</Link>
      }
      about={
        <>
          <p>
            Between two charged plates the electric force is the same everywhere. So a particle that
            flies in from the side falls towards one plate along a parabola, just as a thrown ball
            falls to the ground. A magnetic field across its path can hold it straight, but only at
            one speed.
          </p>
          <p>
            Limits: the fields stop sharply at the ends of the plates, and speeds stay well below
            that of light, so relativity is left out.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.deflection" />
    </ModelPage>
  );
}
