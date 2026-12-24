import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Resistance of wires and sensors" };

export default function Page() {
  return (
    <ModelPage
      title="Resistance of wires and sensors"
      lead="What sets a resistance?"
      tag={<>IB Foundations · Physics B.5</>}
      about={
        <>
          <p>
            A long, thin wire resists more than a short, thick one. A thermistor or a
            light-dependent resistor changes its resistance with its surroundings, and a second
            resistor turns that into a voltage you can use.
          </p>
          <p>
            Limits: the wire stays at one temperature, and the sensors follow typical curves, not
            exact laws.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.resistance" />
    </ModelPage>
  );
}
