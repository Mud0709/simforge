import type { Metadata } from "next";

import { Nk3Lab } from "@/components/Nk3Lab";

export const metadata: Metadata = { title: "New Keynesian model" };

export default function Nk3Page() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Economy Lab</p>
        <h1>New Keynesian model</h1>
        <p>
          Demand responds to last period&apos;s real interest rate, inflation follows expected
          inflation plus the output gap, and a central bank sets the rate by a Taylor rule. Hit the
          economy with demand, fiscal, monetary or cost-push shocks and see whether the policy rule
          steadies it or makes it overshoot, with the stability triangle showing why.
        </p>
      </header>
      <Nk3Lab withImpulses />
    </>
  );
}
