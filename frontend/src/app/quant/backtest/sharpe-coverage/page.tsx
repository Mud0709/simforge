import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { SharpeCoverageLab } from "@/components/OutOfSampleLab";

export const metadata: Metadata = { title: "Testing Sharpe ratio intervals" };

export default function SharpeCoveragePage() {
  return (
    <ModelPage
      title="How sure is a Sharpe ratio?"
      lead="Simulate returns with a known Sharpe ratio and count how often each interval contains it."
      links={
        <>
          <Link href="/quant/backtest/out-of-sample">Back to the out-of-sample test</Link>
        </>
      }
      about={
        <>
          <p>
            Three ways to put an interval around a Sharpe ratio are tested on simulated returns,
            including returns with fat tails and returns that depend on the day before. Because the
            true Sharpe ratio is chosen by you, the share of intervals that contain it can be
            counted. It needs no dataset.
          </p>
        </>
      }
      foldAbout
    >
      <SharpeCoverageLab />
    </ModelPage>
  );
}
