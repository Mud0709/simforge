import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "IB Foundations: Physics" };

/** The IB Physics modules built so far, by syllabus topic (docs/IB_FOUNDATIONS.md). */
const MODULES = [
  {
    name: "Kinematics and motion graphs",
    syllabus: "A.1 (SL and HL; drag qualitative)",
    href: "/foundations/physics/kinematics",
    description:
      "Constant acceleration on a line with linked s-t, v-t and a-t graphs, then a projectile " +
      "without air resistance, and how air resistance changes its path.",
  },
  {
    name: "Momentum, impulse and collisions",
    syllabus: "A.2 (1-D SL, 2-D HL), energy from A.3",
    href: "/foundations/physics/collisions",
    description:
      "Two bodies collide or push apart: momentum is always conserved, kinetic energy only " +
      "in elastic collisions, and the impulse is the area under a force-time graph.",
  },
  {
    name: "Gravitational fields and circular orbits",
    syllabus: "D.1 (SL; potential, energy and escape speed HL)",
    href: "/foundations/physics/gravity",
    description:
      "Field strength, orbital speed and period, Kepler's third law as a straight line, the " +
      "energy of an orbit, and the null point between two bodies.",
  },
  {
    name: "Simple harmonic motion",
    syllabus: "C.1 (SL; phase angle and energy HL)",
    href: "/foundations/physics/shm",
    description:
      "A mass on a spring or a pendulum: x, v and a against time, a = −ω²x, the period, the " +
      "energy trade, and the pendulum's small-angle period beside its exact one.",
  },
  {
    name: "Radioactive decay as a random process",
    syllabus: "E.3 (SL; decay constant and N = N₀e^(−λt) AHL)",
    href: "/foundations/physics/decay",
    description:
      "Many random runs of the same sample beside the expected exponential: half-life read off " +
      "noisy graphs, the spread from run to run, and the activity of one run.",
  },
  {
    name: "Propagating uncertainties",
    syllabus: "Tool 3: processing uncertainties (SL and HL)",
    href: "/foundations/physics/uncertainty",
    description:
      "Combine two measurements by +, −, ×, ÷ or a power: the IB rule step by step, the true " +
      "worst case, and a random sample that shows the typical spread.",
  },
  {
    name: "Graphs with error bars",
    syllabus: "Tool 3: graphing, max and min gradient lines (SL and HL)",
    href: "/foundations/physics/graphing",
    description:
      "Plot data with error bars: the maximum- and minimum-gradient lines through every bar give the " +
      "gradient's uncertainty, and the page says when no straight line fits.",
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
              Open {m.name}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
