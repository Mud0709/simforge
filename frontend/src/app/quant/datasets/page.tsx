import type { Metadata } from "next";
import Link from "next/link";

import { CleanPanel } from "@/components/CleanPanel";
import { QuantLab } from "@/components/QuantLab";

export const metadata: Metadata = { title: "Dataset profile" };

export default function DatasetProfilePage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Quant Research Lab</p>
        <h1>Dataset profile</h1>
        <p>
          Before analysing data, find out what is actually in it. Import a CSV file (or use a
          bundled sample) to see its column types, missing values, duplicate rows and descriptive
          statistics, with every interpretation rule stated. This describes the file; it does not
          test or predict anything.
        </p>
      </header>
      <QuantLab />
      <CleanPanel />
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
          Forecast a series against simple baselines, and score the forecasts honestly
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
    </>
  );
}
