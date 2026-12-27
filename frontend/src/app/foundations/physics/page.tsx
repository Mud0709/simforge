import type { Metadata } from "next";
import Link from "next/link";

import { LabFigure } from "@/components/LabFigure";
import { PageTransition } from "@/components/PageTransition";
import { ModuleCards, ModuleThemes } from "@/components/ModuleCards";
import { PHYSICS, PHYSICS_THEMES, PHYSICS_LAB } from "@/lib/nav/foundations";

export const metadata: Metadata = { title: "IB Foundations: Physics" };

export default function FoundationsPhysicsPage() {
  return (
    <PageTransition>
      <header className="page-header index-header">
        <LabFigure of="IB Physics" />
        <p className="eyebrow">
          <Link href="/foundations">IB Foundations</Link>
        </p>
        <h1>Physics</h1>
        <p>Short simulations that follow the IB Physics course.</p>
      </header>
      <ModuleThemes modules={PHYSICS} themes={PHYSICS_THEMES} />
      <h2>Also in the syllabus</h2>
      <p>These two are in the main Physics lab and cover damping and resonance.</p>
      <ModuleCards modules={PHYSICS_LAB} />
    </PageTransition>
  );
}
