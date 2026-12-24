import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Phillips curve" };

export default function Page() {
  return (
    <ModelPage
      title="Phillips curve"
      lead="Can we trade inflation for jobs?"
      tag={<>IB Foundations · Economics 3.3 (HL)</>}
      about={
        <>
          <p>
            When spending rises, firms hire more people and prices rise faster, so for a while there
            is less unemployment and more inflation. That is the short-run Phillips curve. Workers
            then ask for wages that keep up with prices, and unemployment goes back to its natural
            rate.
          </p>
          <p>
            Limits: the curve is a straight line and people expect the inflation they last saw. In
            real data the link is loose, and it changes from decade to decade.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.phillips" />
    </ModelPage>
  );
}
