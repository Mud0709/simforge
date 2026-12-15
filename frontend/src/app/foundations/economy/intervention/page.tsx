import type { Metadata } from "next";

import { InterventionLab } from "@/components/InterventionLab";

export const metadata: Metadata = { title: "Taxes, subsidies and price controls" };

export default function InterventionPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">IB Foundations · Economics 2.7</p>
        <h1>Taxes, subsidies and price controls</h1>
        <p>
          Put a tax or subsidy on a market, or fix a maximum or minimum price, and see who pays, who
          gains, what the government spends or collects, and how much welfare is lost. The
          straight-line curves are a SimForge modelling choice that makes every number exact; IB
          answers usually use diagrams.
        </p>
      </header>
      <InterventionLab />
    </>
  );
}
