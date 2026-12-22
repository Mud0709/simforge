import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { BacktestLab } from "@/components/BacktestLab";

export const metadata: Metadata = { title: "Backtesting" };

export default function BacktestPage() {
  return (
    <ModelPage
      title="Backtesting"
      lead="Replay a trading rule one day at a time and compare it with simply holding."
      links={
        <>
          <Link href="/quant/backtest/out-of-sample">Test the rule out of sample</Link>
          <Link href="/quant/backtest/sharpe-coverage">How sure is a Sharpe ratio?</Link>
        </>
      }
      about={
        <>
          <p>
            Replay a simple trading rule on a price series, one day at a time, using only the prices
            it could have seen. Each decision is traded at the next close and pays a cost. The
            result sits beside simply buying and holding over the same days, because a rule is only
            interesting if it beats doing nothing clever.
          </p>
        </>
      }
      foldAbout
    >
      <BacktestLab />
      <p className="next-step">
        <Link href="/quant/overfitting" data-testid="backtest-to-overfitting">
          Try a whole grid of settings and see how much of the best one is luck
        </Link>
      </p>
    </ModelPage>
  );
}
