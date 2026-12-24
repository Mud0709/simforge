import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { SolowLab } from "@/components/SolowLab";

export const metadata: Metadata = { title: "Solow growth model" };

export default function SolowPage() {
  return (
    <ModelPage
      title="Solow growth model"
      words={["effectiveWorker", "kStar", "capitalShare", "goldenRule", "halfLife"]}
      lead="Can a country get rich just by saving more?"
      about={
        <>
          <p>
            How much a country saves determines how much capital it builds up, and so how much it
            can produce. Change the savings rate in a chosen year and watch the economy move to a
            new steady state. Every run compares a baseline with the policy scenario, in discrete
            annual time.
          </p>
          <p>
            Limits: there are no recessions, no government and no trade, and technology improves at
            a fixed rate. It shows why saving alone runs out of power; it does not forecast a real
            country.
          </p>
        </>
      }
    >
      <SolowLab />
    </ModelPage>
  );
}
