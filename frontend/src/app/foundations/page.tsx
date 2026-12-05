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
        <h1>IB Foundations</h1>
        <p>
          Short simulations matched to the IB Diploma syllabus, held to the same standards as the
          main labs: stated assumptions and units, checked inputs, and every result labelled by how
          it was obtained. Each module marks what the IB guide requires and what goes beyond it.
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
