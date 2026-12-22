import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3Lab } from "@/components/Nk3Lab";

export const metadata: Metadata = { title: "New Keynesian model" };

export default function Nk3Page() {
  return (
    <ModelPage
      title="New Keynesian model"
      lead="Hit the economy with a shock and see whether the central bank steadies it."
      links={
        <>
          <Link href="/economy/nk3/impulse-responses">Impulse responses</Link>
          <Link href="/economy/nk3/schools">Schools of thought</Link>
          <Link href="/economy/nk3/monte-carlo">Monte Carlo</Link>
          <Link href="/economy/nk3/sensitivity">Sensitivity</Link>
        </>
      }
      about={
        <>
          <p>
            Demand responds to last period&apos;s real interest rate, inflation follows expected
            inflation plus the output gap, and a central bank sets the rate by a Taylor rule. Hit
            the economy with demand, fiscal, monetary or cost-push shocks and see whether the policy
            rule steadies it or makes it overshoot, with the stability triangle showing why.
          </p>
        </>
      }
    >
      <Nk3Lab />
    </ModelPage>
  );
}
