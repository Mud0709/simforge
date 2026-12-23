import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { SharpeCoverageLab } from "@/components/OutOfSampleLab";

export const metadata: Metadata = { title: "Testing Sharpe ratio intervals" };

export default function SharpeCoveragePage() {
  return (
    <ModelPage
      title="Testing Sharpe ratio intervals"
      words={["sharpe", "coverage", "bootstrap"]}
      lead="How sure can you be of a Sharpe ratio?"
      links={
        <>
          <Link href="/quant/backtest/out-of-sample">Back to the out-of-sample test</Link>
        </>
      }
      about={
        <>
          <p>
            Three ways to put an interval around a Sharpe ratio are tested on simulated returns,
            including returns with more extreme values and returns that depend on the one before.
            You choose the true Sharpe ratio, so the share of intervals that contain it can be
            counted. No dataset is needed.
          </p>
          <p>
            Limits: the formulas behind two of the intervals are approximate and need many returns.
            Only three kinds of simulated returns are tested, and real returns can behave worse.
          </p>
        </>
      }
      foldAbout
    >
      <SharpeCoverageLab />
    </ModelPage>
  );
}
