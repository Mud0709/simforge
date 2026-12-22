import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { ForecastLab } from "@/components/ForecastLab";

export const metadata: Metadata = { title: "Forecasting" };

export default function ForecastPage() {
  return (
    <>
      <PageHeader
        title="Forecasting"
        lead="Forecast a column a few steps ahead, then test every method on data it has not seen."
        links={<Link href="/quant/forecast/coverage">Can you trust the interval? Test it</Link>}
      >
        <p>
          Forecast one column a few steps ahead with four simple baselines (the mean, the last
          value, the value one season ago and a straight-line drift) and an AR(p) model, each with
          80% and 95% intervals. Then test every method fairly: refit it at many past points using
          only the data before each one, and compare its errors with the naive forecast. A
          simulation checks whether the intervals catch the future as often as they say they will.
        </p>
      </PageHeader>
      <ForecastLab />
    </>
  );
}
