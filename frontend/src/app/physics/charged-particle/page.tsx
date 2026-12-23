import type { Metadata } from "next";

import { ChargedLab } from "@/components/ChargedLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Charge in a magnetic field" };

export default function ChargedPage() {
  return (
    <ModelPage
      title="Charge in a magnetic field"
      lead="What sets the size and time of the circle?"
      about={
        <>
          <p>
            A charged particle flies across a uniform magnetic field, at right angles to it. The
            magnetic force is always at right angles to the velocity, so it turns the particle
            without speeding it up or slowing it down. A constant sideways force means a circle.
          </p>
          <p>
            Limits: the particle never gets close to the speed of light, so relativity is left out
            and the results say how much that costs. No electric field, and no energy lost as
            radiation.
          </p>
        </>
      }
    >
      <ChargedLab />
    </ModelPage>
  );
}
