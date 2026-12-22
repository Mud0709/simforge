import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { ResonanceLab } from "@/components/ResonanceSweepPanel";

export const metadata: Metadata = { title: "Resonance curve" };

export default function ResonancePage() {
  return (
    <>
      <PageHeader
        title="Resonance curve"
        lead="Push a mass on a spring at many frequencies and find the one it answers to most."
        links={
          <>
            <Link href="/physics/oscillator">Back to the oscillator</Link>
          </>
        }
      >
        <p>
          A damped oscillator is driven at each frequency in a range until the start-up motion has
          died away, and its steady amplitude is measured. The dashed curve is the exact formula and
          the points are the solver&apos;s, so you can see how closely they agree. With heavy
          damping there is no peak at all.
        </p>
      </PageHeader>
      <ResonanceLab />
    </>
  );
}
