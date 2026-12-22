import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { OutOfSampleLab } from "@/components/OutOfSampleLab";

export const metadata: Metadata = { title: "Out of sample" };

export default function OutOfSamplePage() {
  return (
    <ModelPage
      title="Out-of-sample test"
      lead="Choose a rule's settings on past prices, then judge them on prices they never saw."
      links={
        <>
          <Link href="/quant/backtest">Back to backtesting</Link>
          <Link href="/quant/backtest/sharpe-coverage">How sure is a Sharpe ratio?</Link>
        </>
      }
      about={
        <>
          <p>
            A holdout chooses once, on the first part of the prices, and tests on the rest. A
            walk-forward test chooses again before every test window. Either way the winner is
            judged only on later prices, and the result comes with intervals for its Sharpe ratio.
          </p>
        </>
      }
      foldAbout
    >
      <OutOfSampleLab />
    </ModelPage>
  );
}
