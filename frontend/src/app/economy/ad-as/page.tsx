import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { AdAsLab } from "@/components/AdAsLab";

export const metadata: Metadata = { title: "AD-AS model" };

export default function AdAsPage() {
  return (
    <ModelPage
      title="AD-AS model"
      lead="Hit an economy with a shock and watch output and prices move, then settle."
      about={
        <>
          <p>
            Aggregate demand slopes down; short-run aggregate supply slopes up and shifts as firms
            expect this period&apos;s prices to repeat last period&apos;s. Hit the economy with
            demand, fiscal, monetary or cost-push shocks and watch output and prices move away from
            potential and then drift back, period by period, with the AD-AS diagram showing why.
          </p>
        </>
      }
    >
      <AdAsLab />
    </ModelPage>
  );
}
