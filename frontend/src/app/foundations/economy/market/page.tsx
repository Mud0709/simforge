import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { MarketLab } from "@/components/MarketLab";

export const metadata: Metadata = { title: "Market equilibrium and elasticity" };

export default function MarketPage() {
  return (
    <ModelPage
      title="Market equilibrium and elasticity"
      lead="What moves the price?"
      tag={<>IB Foundations · Economics 2.1-2.3, 2.5-2.6</>}
      about={
        <>
          <p>
            Shift demand or supply and compare the equilibrium before and after. Set a price above
            or below equilibrium to see a surplus or a shortage. The full results also give PED, YED
            and PES, and show whether a price rise brings in more revenue or less.
          </p>
          <p>
            Limits: the curves are straight lines so that every number can be worked out exactly,
            and real ones may not be. The model compares two equilibria; it doesn&apos;t show how
            the price gets from one to the other or how long that takes.
          </p>
        </>
      }
    >
      <MarketLab />
    </ModelPage>
  );
}
