import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { RegressionCoverageLab } from "@/components/RegressionLab";

export const metadata: Metadata = { title: "Testing regression intervals" };

export default function RegressionCoveragePage() {
  return (
    <ModelPage  title="Can you trust a regression interval?" lead="Draw many samples with a known slope and count how often each interval contains it." links={<><Link href="/quant/regression">Back to regression</Link></>}
      about={<>        <p>The usual standard errors assume the scatter around the line is the same everywhere. Here you can break that assumption on purpose and see which kinds of standard error still keep their 95% promise. It needs no dataset.</p></>}
      foldAbout
    >
      <RegressionCoverageLab />
    </ModelPage>
  );
}
