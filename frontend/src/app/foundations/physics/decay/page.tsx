import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { DecayLab } from "@/components/DecayLab";

export const metadata: Metadata = { title: "Radioactive decay as a random process" };

export default function DecayPage() {
  return (
    <ModelPage
      title="Radioactive decay as a random process"
      lead="How can random decays give a steady half-life?"
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link> · E.3
        </>
      }
      about={
        <>
          <p>
            Every nucleus has the same chance of decaying in each moment, and nobody can say which
            goes next. Run the same sample several times and every run is different, but with many
            nuclei they all stay close to the same exponential curve. A half-life read off one run
            is an estimate.
          </p>
          <p>
            Limits: a nucleus that decays is gone, with no decay chain, background radiation or
            detector. The model assumes decay is random and spontaneous, so it can&apos;t prove it.
          </p>
        </>
      }
    >
      <DecayLab />
    </ModelPage>
  );
}
