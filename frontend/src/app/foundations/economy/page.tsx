import type { Metadata } from "next";
import Link from "next/link";

import { LabFigure } from "@/components/LabFigure";
import { PageTransition } from "@/components/PageTransition";
import { ModuleThemes } from "@/components/ModuleCards";
import { ECONOMICS, ECONOMICS_THEMES } from "@/lib/nav/foundations";

export const metadata: Metadata = { title: "IB Foundations: Economics" };

export default function FoundationsEconomyPage() {
  return (
    <PageTransition>
      <header className="page-header index-header">
        <LabFigure of="IB Economics" />
        <p className="eyebrow">
          <Link href="/foundations">IB Foundations</Link>
        </p>
        <h1>Economics</h1>
        <p>
          Short simulations that follow the IB Economics course. Each one says which parts are in
          the syllabus and which go beyond it.
        </p>
      </header>
      <ModuleThemes modules={ECONOMICS} themes={ECONOMICS_THEMES} />
    </PageTransition>
  );
}
