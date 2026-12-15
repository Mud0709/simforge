import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "IB Foundations" };

const SUBJECTS = [
  {
    name: "Physics",
    href: "/foundations/physics",
    description: "IB Physics (SL and HL): simple simulations of the syllabus topics.",
  },
  {
    name: "Economics",
    href: "/foundations/economy",
    description: "IB Economics: diagrams you can move, from markets to macroeconomics.",
  },
  {
    name: "Quant",
    href: "/foundations/quant",
    description: "IB Mathematics: statistics and data, step by step.",
  },
] as const;

/**
 * The IB Foundations area (Track A): simpler, IB-aligned simulations kept apart from the main
 * labs. Each subject page lists its own modules.
 */
export default function FoundationsPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">IB Foundations</p>
        <h1>Simulations for the IB syllabus</h1>
        <p>
          Short simulations for IB Physics, Economics and Maths. Each module marks which parts are
          in the IB guide and which go further, and labels every number by how it was worked out.
        </p>
      </header>
      <ul className="modules">
        {SUBJECTS.map((s) => (
          <li key={s.name} className="card module">
            <h2>{s.name}</h2>
            <p>{s.description}</p>
            <Link className="button" href={s.href}>
              Open {s.name}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
