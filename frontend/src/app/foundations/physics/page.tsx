import type { Metadata } from "next";
import Link from "next/link";

import { ModuleCards } from "@/components/ModuleCards";

export const metadata: Metadata = { title: "IB Foundations: Physics" };

/** The IB Physics modules built so far, by syllabus topic (docs/IB_FOUNDATIONS.md). */
const MODULES = [
  {
    name: "Kinematics and motion graphs",
    syllabus: "A.1 (SL and HL; drag qualitative)",
    href: "/foundations/physics/kinematics",
    description:
      "Constant acceleration on a line, with its s-t, v-t and a-t graphs. Then a projectile, " +
      "with and without air resistance.",
  },
  {
    name: "Momentum, impulse and collisions",
    syllabus: "A.2 (1-D SL, 2-D HL), energy from A.3",
    href: "/foundations/physics/collisions",
    description:
      "Two bodies collide or push apart. See what happens to momentum and kinetic energy, and " +
      "read the impulse off a force-time graph.",
  },
  {
    name: "Gravitational fields and circular orbits",
    syllabus: "D.1 (SL; potential, energy and escape speed HL)",
    href: "/foundations/physics/gravity",
    description:
      "Put a satellite in orbit and get its field strength, speed, period and energy. Or find " +
      "where the fields of two bodies cancel.",
  },
  {
    name: "Simple harmonic motion",
    syllabus: "C.1 (SL; phase angle and energy HL)",
    href: "/foundations/physics/shm",
    description:
      "A mass on a spring or a pendulum: its motion graphs, period and energy. The pendulum's " +
      "small-angle period is shown beside its exact one.",
  },
  {
    name: "Radioactive decay as a random process",
    syllabus: "E.3 (SL; decay constant and N = N₀e^(−λt) AHL)",
    href: "/foundations/physics/decay",
    description:
      "Let the same sample decay many times, read the half-life off the graph and compare it with " +
      "the true value.",
  },
  {
    name: "Propagating uncertainties",
    syllabus: "Tool 3: processing uncertainties (SL and HL)",
    href: "/foundations/physics/uncertainty",
    description:
      "Combine two measurements by +, −, ×, ÷ or a power. See the IB rule step by step, the true " +
      "worst case and the typical spread.",
  },
  {
    name: "Graphs with error bars",
    syllabus: "Tool 3: graphing, max and min gradient lines (SL and HL)",
    href: "/foundations/physics/graphing",
    description:
      "Plot data with error bars and get the maximum- and minimum-gradient lines, the gradient's " +
      "uncertainty, and a warning when no straight line fits.",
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
        <p>Short simulations that follow the IB Physics course. More topics are planned.</p>
      </header>
      <ModuleCards modules={MODULES} />
    </>
  );
}
