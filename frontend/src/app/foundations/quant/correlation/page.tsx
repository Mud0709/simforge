import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Correlation and regression" };

export default function Page() {
  return (
    <ModelPage
      title="Correlation and regression"
      lead="Can one thing predict the other?"
      tag={<>IB Foundations · Maths AA 4.4 and 4.10</>}
      about={
        <>
          <p>
            If two things move together, one can help you guess the other. r measures how close the
            points are to a straight line, from −1 to 1. The line of best fit then turns a value of
            one into a guess for the other. The starting data are made up: hours of revision (x) and
            test score (y) of eight students.
          </p>
          <p>
            Limits: only straight-line links count here, and a link does not show that one thing
            causes the other. Words such as “well” and “roughly” are a rule of thumb: 0.9 and 0.6
            for the size of r.
          </p>
        </>
      }
    >
      <KitLab id="quant.foundations.regression" />
    </ModelPage>
  );
}
