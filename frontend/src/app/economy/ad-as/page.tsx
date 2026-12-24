import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { AdAsLab } from "@/components/AdAsLab";

export const metadata: Metadata = { title: "AD-AS model" };

export default function AdAsPage() {
  return (
    <ModelPage
      title="AD-AS model"
      words={["logPoints", "adSlope", "srasSlope", "persistence", "halfLife"]}
      lead="Does a shock change output for good?"
      about={
        <>
          <p>
            Aggregate demand (AD) slopes down. Short-run aggregate supply (SRAS) slopes up, and it
            shifts because firms expect prices to stay where they were last period. A shock moves
            output and prices away from normal, and prices then adjust until output is back at
            potential. You can use demand, fiscal, monetary or cost-push shocks.
          </p>
          <p>
            Limits: potential output never changes, so nothing here can make the country richer or
            poorer for good. Firms only look at last period&apos;s prices, and if they looked ahead,
            prices would adjust faster.
          </p>
        </>
      }
    >
      <AdAsLab />
    </ModelPage>
  );
}
