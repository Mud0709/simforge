import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { CorrelationLab } from "@/components/CorrelationLab";

export const metadata: Metadata = { title: "Correlation" };

export default function CorrelationPage() {
  return (
    <>
      <PageHeader
        title="Correlation"
        lead="Measure how strongly columns move together, and how sure you can be about it."
        links={<Link href="/quant/correlation/coverage">Can you trust the interval? Test it</Link>}
      >
        <p>
          Measure how strongly pairs of numeric columns move together, with p-values and confidence
          intervals that state their assumptions. Correlation is not causation, and a straight-line
          measure can miss a curved relationship.
        </p>
      </PageHeader>
      <CorrelationLab />
    </>
  );
}
