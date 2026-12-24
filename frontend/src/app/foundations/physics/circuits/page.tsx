import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Resistors in circuits" };

export default function Page() {
  return (
    <ModelPage
      title="Resistors in circuits"
      lead="How do resistors share the current and voltage?"
      tag={<>IB Foundations · Physics B.5</>}
      about={
        <>
          <p>
            Resistors in a line all have the same current and share the voltage. Resistors side by
            side all have the same voltage and share the current. The cell has some resistance of
            its own, so it keeps part of its voltage.
          </p>
          <p>
            Limits: each resistor keeps the same resistance however hot it gets, and the wires have
            none.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.circuits" />
    </ModelPage>
  );
}
