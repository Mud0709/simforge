import type { Metadata } from "next";
import Link from "next/link";

import { ModuleCards } from "@/components/ModuleCards";

export const metadata: Metadata = { title: "IB Foundations: Economics" };

/** The IB Economics modules built so far, by syllabus topic (docs/IB_FOUNDATIONS.md). */
const MODULES = [
  {
    name: "Market equilibrium and elasticity",
    syllabus: "2.1 to 2.3, 2.5 (PED, YED) and 2.6 (PES)",
    href: "/foundations/economy/market",
    description:
      "Shift demand or supply and see what happens to the price and quantity. Also covers " +
      "consumer and producer surplus, shortages and elasticities.",
  },
  {
    name: "Taxes, subsidies and price controls",
    syllabus: "2.7 role of government",
    href: "/foundations/economy/intervention",
    description:
      "Add an indirect tax, a subsidy or a price limit and see who gains, who loses and how " +
      "much welfare is lost.",
  },
  {
    name: "Lorenz curve and Gini coefficient",
    syllabus: "3.4 inequality",
    href: "/foundations/economy/inequality",
    description:
      "Set each group's income to get the Lorenz curve and the Gini coefficient. Then add a tax " +
      "and a transfer and see how much they change.",
  },
] as const;

export default function FoundationsEconomyPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations">IB Foundations</Link>
        </p>
        <h1>Economics</h1>
        <p>
          Short simulations that follow the IB Economics course. Each one says which parts are in
          the syllabus and which go beyond it.
        </p>
      </header>
      <ModuleCards modules={MODULES} />
      <p className="note">Externalities, the AD-AS diagram and other topics are planned.</p>
    </>
  );
}
