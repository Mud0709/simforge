import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { SeriesLab } from "@/components/SeriesLab";

export const metadata: Metadata = { title: "Time series" };

export default function SeriesPage() {
  return (
    <ModelPage
      title="Time series"
      words={["autocorrelation", "unitRoot", "kpss", "stl", "pacf", "lag", "pValue"]}
      lead="Does this series wander off, or come back?"
      about={
        <>
          <p>
            One column is read in time order. You can transform it (log, differences or returns),
            watch how its spread changes over time, and see how much each value depends on the ones
            before it (autocorrelation). Two tests, ADF and KPSS, check whether it settles around a
            level, and STL splits it into a trend, a season and what is left.
          </p>
          <p>
            Limits: the tests need at least 50 values, and they give evidence, never proof. The page
            assumes the rows are equally spaced in time and doesn&apos;t check it.
          </p>
        </>
      }
      foldAbout
    >
      <SeriesLab />
    </ModelPage>
  );
}
