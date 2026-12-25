import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Fiscal policy" };

export default function Page() {
  return (
    <ModelPage
      title="Fiscal policy"
      lead="Can the government spend its way out of a slump?"
      tag={<>IB Foundations · Economics 3.6</>}
      links={
        <Link href="/economy/multiplier">
          Follow the multiplier through time in the Economics lab
        </Link>
      }
      about={
        <>
          <p>
            A government can close a gap by spending more or taxing less, or cool an economy down by
            doing the opposite. Every dollar it spends is income for someone, who saves part of it,
            pays tax on it, buys imports with it and spends the rest at home. So demand can move by
            more than the first dollar: that is the multiplier.
          </p>
          <p>
            Limits: the curves are straight lines with made-up numbers. How much investment is
            crowded out is your choice, not a result, and the time that budgets take to pass and to
            work is left out.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.fiscal_policy" />
    </ModelPage>
  );
}
