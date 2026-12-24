import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Springs" };

export default function Page() {
  return (
    <ModelPage
      title="Springs"
      lead="How much energy does a spring store?"
      tag={<>IB Foundations · Physics A.2, A.3</>}
      about={
        <>
          <p>
            A spring pulls back in proportion to how far it is stretched. The work you do on it is
            stored, and can be given back all at once.
          </p>
          <p>
            Limits: the spring keeps to Hooke’s law however far it goes, has no mass and rubs
            against nothing.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.springs" />
    </ModelPage>
  );
}
