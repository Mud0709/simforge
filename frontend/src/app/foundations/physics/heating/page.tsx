import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Heating and changing phase" };

export default function Page() {
  return (
    <ModelPage
      title="Heating and changing phase"
      lead="Why does the temperature stop rising?"
      tag={<>IB Foundations · Physics B.1</>}
      about={
        <>
          <p>
            Heat a block of ice at a steady rate and its temperature rises, stops, rises, and stops
            again. While it melts or boils, the energy goes into pulling its particles apart instead
            of making them faster.
          </p>
          <p>
            Limits: no heat escapes, the sample is the same temperature all through, and each heat
            capacity stays the same at every temperature. The starting values are for water at
            normal pressure.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.heating" />
    </ModelPage>
  );
}
