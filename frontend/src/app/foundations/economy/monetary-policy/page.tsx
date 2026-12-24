import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Monetary policy" };

export default function Page() {
  return (
    <ModelPage
      title="Monetary policy"
      lead="How do interest rates steer the economy?"
      tag={<>IB Foundations · Economics 3.5</>}
      about={
        <>
          <p>
            A central bank can’t tell people to spend, but it can change what borrowing costs. A
            lower interest rate makes loans cheaper and saving less rewarding, so consumption and
            investment rise and demand shifts right. A higher one does the opposite.
          </p>
          <p>
            Limits: the curves are straight lines with made-up numbers, the exchange rate is left
            out, and nothing is said about how long it all takes. In real economies that is often
            more than a year.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.monetary_policy" />
    </ModelPage>
  );
}
