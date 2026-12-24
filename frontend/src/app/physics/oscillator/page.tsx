import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { OscillatorLab } from "@/components/OscillatorLab";

export const metadata: Metadata = { title: "Harmonic oscillator" };

export default function OscillatorPage() {
  return (
    <ModelPage
      title="Harmonic oscillator: simple, damped and driven"
      words={["omega0", "zeta", "drive", "phaseLag", "tolerance"]}
      lead="What makes a swing die out?"
      links={
        <>
          <Link href="/physics/oscillator/resonance">Measure the resonance curve</Link>
          <Link href="/physics/oscillator/integrators">Compare integrators on the oscillator</Link>
        </>
      }
      about={
        <>
          <p>
            A mass on a spring, <i>m</i>x″ + <i>b</i>x′ + <i>k</i>x = <i>F</i>₀ cos(<i>ωt</i>).
            Damping always pushes against the motion, and the drive is a push that goes back and
            forth. The solver&apos;s answer is compared with the exact solution on every run.
          </p>
          <p>
            Limits: the damping force here grows in step with speed, like something moving slowly
            through oil. Dry rubbing and fast motion through air slow things down differently.
          </p>
        </>
      }
    >
      <OscillatorLab />
    </ModelPage>
  );
}
