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
      "Shift demand or supply and watch the price and quantity move, with consumer and producer " +
      "surplus, shortages, and how strongly buyers and sellers respond.",
  },
  {
    name: "Taxes, subsidies and price controls",
    syllabus: "2.7 role of government",
    href: "/foundations/economy/intervention",
    description:
      "Add an indirect tax, a subsidy, a maximum or a minimum price, and see who pays, who " +
      "gains, what the government collects or spends, and the welfare lost.",
  },
  {
    name: "Lorenz curve and Gini coefficient",
    syllabus: "3.4 inequality",
    href: "/foundations/economy/inequality",
    description:
      "Set each group's income, draw the Lorenz curve, read the Gini coefficient, then add a " +
      "tax and a transfer and see how far they move it.",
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
          Simpler simulations that follow the IB Economics course. Each one states which parts are
          in the syllabus and which are SimForge extensions.
        </p>
      </header>
      <ModuleCards modules={MODULES} />
      <p className="note">
        Further modules (externalities, the AD-AS diagram and more) are listed in the roadmap&apos;s
        Track A.
      </p>
    </>
  );
}
