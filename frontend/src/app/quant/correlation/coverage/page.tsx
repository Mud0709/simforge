import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { CorrelationCoverageLab } from "@/components/CorrelationLab";

export const metadata: Metadata = { title: "Testing correlation intervals" };

export default function CorrelationCoveragePage() {
  return (
    <ModelPage  title="Can you trust a correlation interval?" lead="Draw many samples where the true correlation is known and count how often the interval contains it." links={<><Link href="/quant/correlation">Back to correlation</Link></>}
      about={<>        <p>A 95% interval is a promise about a method: over many samples, about 95% of its intervals should contain the true value. Here the truth is chosen by you, so the promise can be checked. It needs no dataset.</p></>}
      foldAbout
    >
      <CorrelationCoverageLab />
    </ModelPage>
  );
}
