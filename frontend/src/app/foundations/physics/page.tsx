import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "IB Foundations: Physics" };

/** The IB Physics modules built so far, by syllabus topic (docs/IB_FOUNDATIONS.md). */
const MODULES = [
  {
    name: "Momentum, impulse and collisions",
    syllabus: "A.2 (1-D SL, 2-D HL), energy from A.3",
    href: "/foundations/physics/collisions",
    description:
      "Two bodies collide or push apart: momentum is always conserved, kinetic energy only " +
      "in elastic collisions, and the impulse is the area under a force-time graph.",
  },
] as const;

export default function FoundationsPhysicsPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations">IB Foundations</Link>
        </p>
        <h1>Physics</h1>
        <p>
          IB Physics modules, each a short precursor to a model in the main Physics Lab. The rest of
          the catalogue is planned in the roadmap.
        </p>
      </header>
      <ul className="modules">
        {MODULES.map((m) => (
          <li key={m.name} className="card module">
            <h2>{m.name}</h2>
            <p>
              <span className="badge">IB {m.syllabus}</span>
            </p>
            <p>{m.description}</p>
            <Link className="button" href={m.href}>
              Open
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
