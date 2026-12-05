import type { Metadata } from "next";

import { MarketLab } from "@/components/MarketLab";

export const metadata: Metadata = { title: "Market equilibrium and elasticity" };

export default function MarketPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">IB Foundations · Economics 2.1-2.3, 2.5-2.6</p>
        <h1>Market equilibrium and elasticity</h1>
        <p>
          Shift demand or supply and watch the equilibrium move. Set the price above or below
          equilibrium to see a surplus or a shortage, then find out why the same price rise raises
          revenue for some goods and lowers it for others. The straight-line equations are a
          SimForge modelling choice that makes every number exact; IB answers usually use diagrams.
        </p>
      </header>
      <MarketLab />
    </>
  );
}
