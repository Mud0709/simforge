import type { Metadata } from "next";
import Link from "next/link";

import { PageTransition } from "@/components/PageTransition";
import { QuestionList } from "@/components/QuestionList";
import { ECONOMICS, MATHS, PHYSICS } from "@/lib/nav/foundations";

export const metadata: Metadata = { title: "IB Foundations" };

const SUBJECTS = [
  { name: "Physics", href: "/foundations/physics", modules: PHYSICS },
  { name: "Economics", href: "/foundations/economy", modules: ECONOMICS },
  { name: "Maths", href: "/foundations/quant", modules: MATHS },
];

/**
 * The IB Foundations area (Track A): simpler, IB-aligned simulations kept apart from the main
 * labs. Each subject page says which part of the guide a module follows.
 */
export default function FoundationsPage() {
  return (
    <PageTransition>
      <header className="page-header">
        <h1>Simulations for the IB syllabus</h1>
        <p>
          Shorter simulations for IB Physics, Economics and Maths. Each one says which parts are in
          the IB guide and which go past it.
        </p>
      </header>
      <div className="home-labs">
        {SUBJECTS.map((s) => (
          <section key={s.name} className="card">
            <h2>
              <Link href={s.href}>IB {s.name}</Link>
            </h2>
            <QuestionList
              links={s.modules.map((m) => ({ href: m.href, label: m.name, question: m.question }))}
            />
          </section>
        ))}
      </div>
    </PageTransition>
  );
}
