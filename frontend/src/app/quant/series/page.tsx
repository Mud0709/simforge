import type { Metadata } from "next";

import { SeriesLab } from "@/components/SeriesLab";

export const metadata: Metadata = { title: "Time series" };

export default function SeriesPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Quant Research Lab</p>
        <h1>Time series</h1>
        <p>
          Read one column in time order. Transform it (log, differences or returns), watch its
          spread move with a rolling standard deviation, see how much each value remembers the ones
          before it (autocorrelation), test whether it wanders without settling (ADF and KPSS side
          by side) and split it into trend, season and remainder (STL). Every band and p-value says
          what it assumes.
        </p>
      </header>
      <SeriesLab />
    </>
  );
}
