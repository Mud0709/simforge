import type { Metadata } from "next";

import { RegressionLab } from "@/components/RegressionLab";

export const metadata: Metadata = { title: "Regression" };

export default function RegressionPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Quant Research Lab</p>
        <h1>Regression</h1>
        <p>
          Fit a straight-line model (ordinary least squares) of one column on up to ten others, with
          standard errors that say which assumptions they need. Check the fit with residual plots
          and diagnostic tests, then test the standard errors by simulation: when the spread of the
          errors changes, how often does a 95% interval really contain the true slope? A regression
          coefficient measures association in this data, not cause and effect.
        </p>
      </header>
      <RegressionLab />
    </>
  );
}
