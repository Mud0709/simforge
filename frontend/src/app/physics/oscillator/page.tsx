import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { OscillatorLab } from "@/components/OscillatorLab";

export const metadata: Metadata = { title: "Harmonic oscillator" };

export default function OscillatorPage() {
  return (
    <>
      <PageHeader
        title="Harmonic oscillator: simple, damped and driven"
        lead="Pull a mass on a spring, let go, then add friction or a push."
        links={
          <>
            <Link href="/physics/oscillator/resonance">Measure the resonance curve</Link>
            <Link href="/physics/oscillator/integrators">
              Compare integrators on the oscillator
            </Link>
          </>
        }
      >
        <p>
          A mass on a spring, <i>m</i>x″ + <i>b</i>x′ + <i>k</i>x = <i>F</i>₀ cos(<i>ωt</i>). Choose
          a preset or set the mass, spring, damping and drive yourself. The solver&apos;s answer is
          compared with the exact solution, the energy balance is checked, and a driven run shows
          its resonance curve.
        </p>
      </PageHeader>
      <OscillatorLab />
    </>
  );
}
