import type { Metadata } from "next";
import Link from "next/link";

import { ModuleCards } from "@/components/ModuleCards";

export const metadata: Metadata = { title: "IB Foundations: Quant" };

const MODULES = [
  {
    name: "Describing data the IB way",
    syllabus: "Maths AA 4.2 and 4.3",
    href: "/foundations/quant/descriptive",
    description:
      "Type in your own data and get its averages, quartiles, standard deviation, outliers and " +
      "box plot. Then see what changes when every value becomes ax + b.",
  },
] as const;

/** IB Foundations, Quant modules (Track A): IB Mathematics analysis and approaches. */
export default function FoundationsQuantPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations">IB Foundations</Link>
        </p>
        <h1>Quant: statistics for IB Maths</h1>
        <p>
          Short statistics simulations for IB Maths. Each number says how it was worked out, and
          every run is saved so you can open it again later.
        </p>
      </header>
      <ModuleCards modules={MODULES} />
    </>
  );
}
