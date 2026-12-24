import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { RegressionCoverageLab } from "@/components/RegressionLab";

export const metadata: Metadata = { title: "Testing regression intervals" };

export default function RegressionCoveragePage() {
  return (
    <ModelPage  title="Testing regression intervals" words={["coverage", "hc3"]} lead="Can you trust the error bars?" links={<><Link href="/quant/regression">Back to regression</Link></>}
      about={<>        <p>The page draws thousands of samples from the line y = 1 + 2x plus random error, works out error bars from each one and counts how many contain the true slope, 2. The usual error bars assume the scatter around the line is the same everywhere, and here you can break that on purpose. You don&apos;t need a dataset.</p>
<p>Limits: every sample in a run uses the same x values, and the scatter is always normal. Other data can give other counts.</p></>}
      foldAbout
    >
      <RegressionCoverageLab />
    </ModelPage>
  );
}
