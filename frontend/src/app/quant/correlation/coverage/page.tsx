import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { CorrelationCoverageLab } from "@/components/CorrelationLab";

export const metadata: Metadata = { title: "Testing correlation intervals" };

export default function CorrelationCoveragePage() {
  return (
    <ModelPage  title="Testing correlation intervals" words={["correlation", "coverage"]} lead="How often does a 95% interval contain the truth?" links={<><Link href="/quant/correlation">Back to correlation</Link></>}
      about={<>        <p>You choose the true correlation. The page draws thousands of samples, works out an interval from each one and counts how many contain the true value. For a 95% interval, about 95% of them should. You don&apos;t need a dataset.</p>
<p>Limits: the samples come from two made-up kinds of data, so real data can do better or worse. A new seed gives slightly different counts.</p></>}
      foldAbout
    >
      <CorrelationCoverageLab />
    </ModelPage>
  );
}
