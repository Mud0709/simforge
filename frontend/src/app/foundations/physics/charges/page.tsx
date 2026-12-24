import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Electric field of two charges" };

export default function Page() {
  return (
    <ModelPage
      title="Electric field of two charges"
      lead="Where is the field of two charges zero?"
      tag={<>IB Foundations · Physics D.2</>}
      about={
        <>
          <p>
            Every charge has a field round it: the force that each coulomb of a small positive
            charge would feel there. Two fields add as arrows. Where two arrows are equally long and
            point opposite ways, nothing is left.
          </p>
          <p>Limits: the charges are points in empty space that stay where they are.</p>
        </>
      }
    >
      <KitLab id="physics.foundations.charges" />
    </ModelPage>
  );
}
