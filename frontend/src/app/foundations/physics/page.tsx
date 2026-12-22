import type { Metadata } from "next";
import Link from "next/link";

import { ModuleCards } from "@/components/ModuleCards";
import { PHYSICS } from "@/lib/nav/foundations";

export const metadata: Metadata = { title: "IB Foundations: Physics" };

export default function FoundationsPhysicsPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations">IB Foundations</Link>
        </p>
        <h1>Physics</h1>
        <p>Short simulations that follow the IB Physics course. More topics are planned.</p>
      </header>
      <ModuleCards modules={PHYSICS} />
    </>
  );
}
