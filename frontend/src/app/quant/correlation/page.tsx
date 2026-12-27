import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { CorrelationLab } from "@/components/CorrelationLab";
import { Maths } from "@/components/Maths";

export const metadata: Metadata = { title: "Correlation" };

export default function CorrelationPage() {
  return (
    <ModelPage
      title="Correlation"
      words={["correlation", "pValue"]}
      lead="Which columns move together?"
      links={<Link href="/quant/correlation/coverage">Test how often the interval is right</Link>}
      about={
        <>
          <p>
            Pearson&apos;s r says how closely two columns follow a straight line, from −1 to 1.
            Spearman&apos;s <Maths text={"r_s"} /> does the same with the order of the values, so it
            also picks up a curve that only rises or only falls. The interval shows how far r could
            be from its true value.
          </p>
          <p>
            Limits: a correlation never shows that one column causes the other. The intervals assume
            the rows don&apos;t affect each other, which is often false for data in time order.
          </p>
        </>
      }
      foldAbout
    >
      <CorrelationLab />
    </ModelPage>
  );
}
