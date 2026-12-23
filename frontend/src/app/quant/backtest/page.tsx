import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { BacktestLab } from "@/components/BacktestLab";

export const metadata: Metadata = { title: "Backtesting" };

export default function BacktestPage() {
  return (
    <ModelPage
      title="Backtesting"
      words={["sharpe", "drawdown", "longShort", "basisPoint"]}
      lead="Does the rule beat simply holding?"
      links={
        <>
          <Link href="/quant/backtest/out-of-sample">Test the rule out of sample</Link>
          <Link href="/quant/backtest/sharpe-coverage">How sure is a Sharpe ratio?</Link>
        </>
      }
      about={
        <>
          <p>
            A simple trading rule is replayed on a price series, one step at a time, using only the
            prices it could have seen. Each decision is traded at the next close and pays a cost.
            The result sits beside buying at the start and holding over the same time.
          </p>
          <p>
            Limits: this is one stretch of past prices, so it can&apos;t show what the rule will do
            next. Trades don&apos;t move the price, short positions pay no borrowing fee and cash
            earns no interest.
          </p>
        </>
      }
      foldAbout
    >
      <BacktestLab />
      <p className="next-step">
        <Link href="/quant/overfitting" data-testid="backtest-to-overfitting">
          Try many settings at once and see how much of the best one is luck
        </Link>
      </p>
    </ModelPage>
  );
}
