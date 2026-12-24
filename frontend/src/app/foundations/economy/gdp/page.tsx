import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Measuring GDP and inflation" };

export default function Page() {
  return (
    <ModelPage
      title="Measuring GDP and inflation"
      lead="Are people really better off?"
      tag={<>IB Foundations · Economics 3.1 and 3.3</>}
      about={
        <>
          <p>
            GDP can grow because a country makes more, because prices rise, or because there are
            more people. Enter two years to separate the three. The settings for the price index
            show how inflation is built from what households buy.
          </p>
          <p>
            Limits: real GDP per person is an average. It leaves out who gets the income, unpaid
            work, health and the environment. The starting numbers are made up.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.gdp" />
    </ModelPage>
  );
}
