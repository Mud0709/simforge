import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Market power" };

export default function Page() {
  return (
    <ModelPage
      title="Market power"
      lead="How much does a firm with no rivals charge?"
      tag={<>IB Foundations · Economics 2.11 (HL)</>}
      about={
        <>
          <p>
            A firm with few rivals can choose its price, but a higher price means fewer buyers. It
            earns the most where one more unit would add as much to its costs as to its revenue: MR
            = MC. That is fewer units, at a higher price, than would be best for everyone.
          </p>
          <p>
            Limits: demand and marginal cost are straight lines with made-up numbers. Oligopoly,
            where a few firms watch each other, isn’t modelled here.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.market_power" />
    </ModelPage>
  );
}
