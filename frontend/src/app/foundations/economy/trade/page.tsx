import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Trade and protection" };

export default function Page() {
  return (
    <ModelPage
      title="Trade and protection"
      lead="Who wins from trade, and who loses?"
      tag={<>IB Foundations · Economics 4.1 and 4.2</>}
      about={
        <>
          <p>
            A country that trades buys or sells at the world price. When that is below the home
            price, buyers gain and home firms lose. Governments often protect those firms: try a
            tariff, a quota or a subsidy and count what each group gains and loses.
          </p>
          <p>
            Limits: the country is too small to move the world price, and every dollar counts the
            same whoever gets it. Jobs, new industries, security and retaliation are left out.
            Calculating the areas is HL.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.trade" />
    </ModelPage>
  );
}
