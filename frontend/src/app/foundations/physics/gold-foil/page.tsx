import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Gold foil" };

export default function Page() {
  return (
    <ModelPage
      title="Gold foil"
      lead="How did a few bounces reveal the nucleus?"
      tag={<>IB Foundations · Physics E.1</>}
      links={<Link href="/foundations/physics/energy-levels">Meet the electrons around it</Link>}
      about={
        <>
          <p>
            Alpha particles and nuclei are both positive, so they repel each other, and more
            strongly the closer they are. Most particles pass far from any nucleus and fly almost
            straight on. The very few that aim right at one come back. That can only happen if
            almost all of the atom’s mass and all of its positive charge sit in a tiny nucleus.
          </p>
          <p>
            Limits: only the electric force acts, and the nucleus stays still. Once the particle
            touches the nucleus the strong force acts as well; the page tells you when.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.gold_foil" />
    </ModelPage>
  );
}
