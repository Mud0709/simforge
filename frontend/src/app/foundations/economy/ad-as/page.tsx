import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "The AD-AS diagram" };

export default function Page() {
  return (
    <ModelPage
      title="The AD-AS diagram"
      lead="Does more spending bring more output, or just higher prices?"
      tag={<>IB Foundations · Economics 3.2</>}
      links={<Link href="/economy/multiplier">See how a change in spending is multiplied</Link>}
      about={
        <>
          <p>
            Aggregate demand is all the spending in an economy, and aggregate supply is what firms
            are willing to make at each price level. Change one and compare the two crossings. The
            Keynesian curve has room for idle workers; the neoclassical one returns to full
            employment in the long run.
          </p>
          <p>
            Limits: the curves are straight and made up, so only the directions carry over to a real
            economy. A change in spending is not multiplied. The guide only asks for the diagrams.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.ad_as" />
    </ModelPage>
  );
}
