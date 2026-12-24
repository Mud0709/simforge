import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { ForecastLab } from "@/components/ForecastLab";

export const metadata: Metadata = { title: "Forecasting" };

export default function ForecastPage() {
  return (
    <ModelPage
      title="Forecasting"
      words={["mase", "ar", "aic", "ljungBox", "lag"]}
      lead="Which method forecasts best?"
      links={<Link href="/quant/forecast/coverage">Can you trust the interval? Test it</Link>}
      about={
        <>
          <p>
            One column is forecast a few steps ahead with four simple methods (the average, the last
            value, the value one season ago and a straight line) and an AR model, which predicts
            each value from the ones just before it. Each forecast has an 80% and a 95% interval.
          </p>
          <p>
            Every method is then tested at many points in the past. It is fitted again using only
            the values before that point, and its misses are compared with those of repeating the
            last value, or the last season.
          </p>
          <p>
            Limits: the best method on this series and period may not be the best on another. Each
            interval is approximate, and is right only if that method&apos;s own picture of the
            series is right.
          </p>
        </>
      }
      foldAbout
    >
      <ForecastLab />
    </ModelPage>
  );
}
