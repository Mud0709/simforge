import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { QuantLab } from "@/components/QuantLab";

export const metadata: Metadata = { title: "Dataset profile" };

export default function DatasetProfilePage() {
  return (
    <ModelPage
      title="Dataset profile"
      lead="Load a CSV file, or a sample, and see what is really in it."
      about={
        <>
          <p>
            Before analysing data, find out what is actually in it. Import a CSV file (or use a
            bundled sample) to see its column types, missing values, duplicate rows and descriptive
            statistics, with every interpretation rule stated. This describes the file; it does not
            test or predict anything.
          </p>
        </>
      }
    >
      <QuantLab />
      <p className="next-step">
        <Link href="/quant/clean" data-testid="to-clean">
          Clean this dataset, step by step, and see what each step changed
        </Link>
      </p>
      <p className="next-step">
        <Link href="/quant/explore" data-testid="to-explore">
          Explore the cleaned table: scatter matrix, time plots and gaps
        </Link>
      </p>
      <p className="next-step">
        <Link href="/quant/correlation" data-testid="to-correlation">
          Measure correlations, with p-values and confidence intervals
        </Link>
      </p>
      <p className="next-step">
        <Link href="/quant/regression" data-testid="to-regression">
          Fit a regression, with diagnostics and robust standard errors
        </Link>
      </p>
      <p className="next-step">
        <Link href="/quant/series" data-testid="to-series">
          Analyse a time series: returns, autocorrelation, stationarity tests and seasons
        </Link>
      </p>
      <p className="next-step">
        <Link href="/quant/forecast" data-testid="to-forecast">
          Forecast a series and compare it with simple baselines
        </Link>
      </p>
      <p className="next-step">
        <Link href="/quant/backtest" data-testid="to-backtest">
          Backtest a trading rule on a price series, with costs and no look-ahead
        </Link>
      </p>
      <p className="next-step">
        <Link href="/quant/overfitting" data-testid="to-overfitting">
          See how much of the best of many trading-rule settings is luck
        </Link>
      </p>
    </ModelPage>
  );
}
