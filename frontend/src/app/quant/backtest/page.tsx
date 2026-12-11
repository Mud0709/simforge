import type { Metadata } from "next";

import { BacktestLab } from "@/components/BacktestLab";
import { OutOfSampleLab } from "@/components/OutOfSampleLab";

export const metadata: Metadata = { title: "Backtesting" };

export default function BacktestPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Quant Research Lab</p>
        <h1>Backtesting</h1>
        <p>
          Replay a simple trading rule on a price series, one day at a time, using only the prices
          it could have seen. Each decision is traded at the next close and pays a cost. The result
          sits beside simply buying and holding over the same days, because a rule is only
          interesting if it beats doing nothing clever.
        </p>
      </header>
      <BacktestLab />
      <OutOfSampleLab />
    </>
  );
}
