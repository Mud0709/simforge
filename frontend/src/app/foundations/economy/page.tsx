import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "IB Foundations: Economics" };

export default function FoundationsEconomyPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">IB Foundations</p>
        <h1>Economics</h1>
        <p>
          Simpler simulations that follow the IB Economics course. Each one states which parts are
          in the syllabus and which are SimForge extensions.
        </p>
      </header>
      <ul>
        <li>
          <Link href="/foundations/economy/market">Market equilibrium and elasticity</Link> (2.1
          demand, 2.2 supply, 2.3 equilibrium and surplus, 2.5 PED and YED, 2.6 PES)
        </li>
        <li>
          <Link href="/foundations/economy/inequality">Lorenz curve and Gini coefficient</Link> (3.4
          inequality, with a tax and transfer)
        </li>
      </ul>
      <p className="note">
        Further modules (taxes and subsidies, externalities, the AD-AS diagram and more) are listed
        in the roadmap&apos;s Track A.
      </p>
    </>
  );
}
