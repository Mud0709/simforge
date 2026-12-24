import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { ResonanceLab } from "@/components/ResonanceSweepPanel";

export const metadata: Metadata = { title: "Resonance curve" };

export default function ResonancePage() {
  return (
    <ModelPage
      title="Resonance curve"
      words={["omega0", "zeta", "drive", "phaseLag", "tolerance"]}
      lead="How fast should you push to make it swing most?"
      links={
        <>
          <Link href="/physics/oscillator">Back to the oscillator</Link>
        </>
      }
      about={
        <>
          <p>
            A mass on a spring is pushed back and forth at one frequency until the swings settle,
            and their size is measured. This is repeated for every frequency in the range. The
            points come from the solver and the dashed curve is the exact formula.
          </p>
          <p>
            Limits: the spring stays perfectly springy however far it stretches, and the damping
            force grows in step with speed. A real spring stops behaving this way in a big swing.
          </p>
        </>
      }
      foldAbout
    >
      <ResonanceLab />
    </ModelPage>
  );
}
