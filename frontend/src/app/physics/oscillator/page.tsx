import type { Metadata } from "next";
import Link from "next/link";

import { OscillatorLab } from "@/components/OscillatorLab";

export const metadata: Metadata = { title: "Harmonic oscillator" };

export default function OscillatorPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Physics Lab</p>
        <h1>Harmonic oscillator: simple, damped and driven</h1>
        <p>
          A mass on a spring, slowed by a drag force proportional to its speed and, if you choose,
          pushed by a force that repeats. Pick a preset or set the mass, stiffness and damping, then
          run it. The motion is compared with the exact solution of <i>m</i>x″ + <i>b</i>x′ +{" "}
          <i>k</i>x = <i>F</i>₀ cos(<i>ωt</i>).
        </p>
        <p>
          <Link href="/physics/oscillator/integrators">Compare integrators on the oscillator</Link>
        </p>
      </header>
      <OscillatorLab />
    </>
  );
}
