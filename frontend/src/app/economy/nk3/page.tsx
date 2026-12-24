import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3Lab } from "@/components/Nk3Lab";

export const metadata: Metadata = { title: "New Keynesian model" };

export default function Nk3Page() {
  return (
    <ModelPage
      title="New Keynesian model"
      words={[
        "nkGaps",
        "logPoints",
        "rule",
        "rateSensitivity",
        "phillips",
        "okun",
        "persistence",
        "triangle",
        "spectralRadius",
      ]}
      lead="Can the central bank bring the economy back to normal?"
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
            Spending depends on last period&apos;s real interest rate. Inflation follows last
            period&apos;s inflation plus the output gap. The central bank sets the rate with a
            Taylor rule: it goes up when inflation is above target or output is above normal. The
            stability triangle shows which settings let the economy settle.
          </p>
          <p>
            Limits: people expect last period&apos;s inflation to repeat, and the interest rate can
            fall as far as the rule asks, with no floor at zero. The settings are illustrative, not
            measured from a real economy.
          </p>
        </>
      }
    >
      <Nk3Lab />
    </ModelPage>
  );
}
