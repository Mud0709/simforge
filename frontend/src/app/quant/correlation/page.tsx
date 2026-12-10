import type { Metadata } from "next";

import { CorrelationLab } from "@/components/CorrelationLab";

export const metadata: Metadata = { title: "Correlation" };

export default function CorrelationPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Quant Research Lab</p>
        <h1>Correlation</h1>
        <p>
          Measure how strongly pairs of numeric columns move together, with p-values and confidence
          intervals that state their assumptions. Then check those intervals by simulation: how
          often does a 95% interval really contain the true correlation? Correlation is not
          causation, and a straight-line measure can miss a curved relationship.
        </p>
      </header>
      <CorrelationLab />
    </>
  );
}
