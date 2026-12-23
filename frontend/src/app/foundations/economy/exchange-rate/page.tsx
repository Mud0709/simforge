import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Exchange rates" };

export default function Page() {
  return (
    <ModelPage
      title="Exchange rates"
      lead="What makes a currency stronger?"
      tag={<>IB Foundations · Economics 4.5</>}
      about={
        <>
          <p>
            A currency has a price like anything else. Foreigners who buy British goods or save in
            Britain want pounds; people in Britain who buy from abroad or save there offer them.
            Shift either side and watch the rate, or fix the rate and see what the central bank has
            to do.
          </p>
          <p>
            Limits: there are only two currencies, and firms keep their own-currency prices when the
            rate moves. The numbers are made up.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.exchange_rate" />
    </ModelPage>
  );
}
