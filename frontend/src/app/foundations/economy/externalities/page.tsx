import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Externalities" };

export default function Page() {
  return (
    <ModelPage
      title="Externalities"
      lead="How much is best for everyone?"
      tag={<>IB Foundations · Economics 2.8</>}
      about={
        <>
          <p>
            Some goods affect people who neither buy nor sell them: smoke from a factory, or a
            vaccine that protects the neighbours too. The market ignores that effect, so it makes
            too much of a harmful good and too little of a helpful one. Pick a side effect, then try
            to correct it.
          </p>
          <p>
            Limits: the harm or good is the same for every unit and known in dollars. Measuring it
            is the hard part in real life. The guide works with diagrams; the straight-line
            equations are added here so that every area can be calculated.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.externalities" />
    </ModelPage>
  );
}
