import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { OutOfSampleLab } from "@/components/OutOfSampleLab";

export const metadata: Metadata = { title: "Out of sample" };

export default function OutOfSamplePage() {
  return (
    <ModelPage
      title="Out-of-sample test"
      words={["outOfSample", "walkForward", "sharpe", "drawdown", "longShort", "bootstrap"]}
      lead="Does the rule still work on prices it never saw?"
      links={
        <>
          <Link href="/quant/backtest">Back to backtesting</Link>
          <Link href="/quant/backtest/sharpe-coverage">How sure is a Sharpe ratio?</Link>
        </>
      }
      about={
        <>
          <p>
            A holdout picks the settings once, on the first part of the prices, and tests them on
            the rest. A walk-forward test picks again before every test window. Either way the
            winner is judged only on later prices, and its Sharpe ratio comes with intervals.
          </p>
          <p>
            Limits: every result comes from one price series, and the intervals are approximate. If
            you keep changing the settings after seeing the answer, the later prices stop being a
            fair test.
          </p>
        </>
      }
      foldAbout
    >
      <OutOfSampleLab />
    </ModelPage>
  );
}
