import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { RegressionLab } from "@/components/RegressionLab";

export const metadata: Metadata = { title: "Regression" };

export default function RegressionPage() {
  return (
    <ModelPage
      title="Regression"
      words={["r2", "hc3", "durbinWatson", "pValue", "qq"]}
      lead="How much of the result does the line explain?"
      links={<Link href="/quant/regression/coverage">Test how often the error bars are right</Link>}
      about={
        <>
          <p>
            The page finds the line with the smallest total of squared vertical distances to the
            points (ordinary least squares). It can use up to ten columns at once to explain one. R²
            is the share of the ups and downs in that column that the line accounts for.
          </p>
          <p>
            The usual error bars assume the points scatter evenly around the line. The robust ones
            don&apos;t, but they need plenty of rows.
          </p>
          <p>
            Limits: a good fit doesn&apos;t show that one column causes the other. The line says
            nothing about values outside the range of your data.
          </p>
        </>
      }
      foldAbout
    >
      <RegressionLab />
    </ModelPage>
  );
}
