import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader";
import { InterventionLab } from "@/components/InterventionLab";

export const metadata: Metadata = { title: "Taxes, subsidies and price controls" };

export default function InterventionPage() {
  return (
    <>
      <PageHeader
        title="Taxes, subsidies and price controls"
        lead="Add a tax, a subsidy or a price limit and see who gains and who loses."
        tag={<>IB Foundations · Economics 2.7</>}
      >
        <p>
          Put a tax or subsidy on a market, or fix a maximum or minimum price, and see who pays, who
          gains, what the government spends or collects, and how much welfare is lost. The
          straight-line curves are a SimForge modelling choice that makes every number exact; IB
          answers usually use diagrams.
        </p>
      </PageHeader>
      <InterventionLab />
    </>
  );
}
