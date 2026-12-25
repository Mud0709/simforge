import type { Metadata } from "next";
import Link from "next/link";

import { LabFigure } from "@/components/LabFigure";
import { PageTransition } from "@/components/PageTransition";
import { ModuleCards } from "@/components/ModuleCards";
import { MATHS } from "@/lib/nav/foundations";

export const metadata: Metadata = { title: "IB Foundations: Quant" };

/** IB Foundations, Quant modules (Track A): IB Mathematics analysis and approaches. */
export default function FoundationsQuantPage() {
  return (
    <PageTransition>
      <header className="page-header index-header">
        <LabFigure of="IB Maths: data" />
        <p className="eyebrow">
          <Link href="/foundations">IB Foundations</Link>
        </p>
        <h1>Quant: statistics for IB Maths</h1>
        <p>
          Short statistics simulations for IB Maths. Each number says how it was worked out, and
          every run is saved so you can open it again later.
        </p>
      </header>
      <ModuleCards modules={MATHS} />
    </PageTransition>
  );
}
