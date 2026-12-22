import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { QuantLab } from "@/components/QuantLab";

export const metadata: Metadata = { title: "Dataset profile" };

export default function DatasetProfilePage() {
  return (
    <ModelPage
      title="Dataset profile"
      lead="What is really in this file?"
      about={
        <>
          <p>
            Load a CSV file, or a sample, to see what type each column is, which values are missing,
            which rows are repeated, and the average and spread of each column of numbers. The rules
            for reading each cell are listed with the result.
          </p>
          <p>
            Limits: this only describes the rows in the file. It can&apos;t tell you whether the
            values are right, or what other data would look like.
          </p>
        </>
      }
    >
      <QuantLab />
      <nav className="card next-steps" aria-labelledby="next-steps">
        <h2 id="next-steps">What to do with this data</h2>
        <ul>
          {" "}
          <li>
            <Link href="/quant/clean" data-testid="to-clean">
              Clean this dataset and see what each step changes
            </Link>
          </li>
          <li>
            <Link href="/quant/explore" data-testid="to-explore">
              Plot the columns against each other and over time
            </Link>
          </li>
          <li>
            <Link href="/quant/correlation" data-testid="to-correlation">
              See which columns move together
            </Link>
          </li>
          <li>
            <Link href="/quant/regression" data-testid="to-regression">
              Fit a line through the data
            </Link>
          </li>
          <li>
            <Link href="/quant/series" data-testid="to-series">
              Study values in time order: returns, trends and seasons
            </Link>
          </li>
          <li>
            <Link href="/quant/forecast" data-testid="to-forecast">
              Forecast the next values and compare with simple guesses
            </Link>
          </li>
          <li>
            <Link href="/quant/backtest" data-testid="to-backtest">
              Test a trading rule on past prices, with costs
            </Link>
          </li>
          <li>
            <Link href="/quant/overfitting" data-testid="to-overfitting">
              See how much of a trading rule&apos;s success is luck
            </Link>
          </li>
        </ul>
      </nav>{" "}
    </ModelPage>
  );
}
