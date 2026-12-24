import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Falling through a fluid" };

export default function Page() {
  return (
    <ModelPage
      title="Falling through a fluid"
      lead="How fast does a ball fall through a fluid?"
      tag={<>IB Foundations · Physics A.2</>}
      about={
        <>
          <p>
            A fluid pushes a ball up with the weight of the fluid it takes the place of, and drags
            on it more the faster it moves. So a falling ball stops speeding up.
          </p>
          <p>
            Limits: Stokes’ law fits small, slow, smooth balls. The page says when yours is too fast
            for it.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.fluid" />
    </ModelPage>
  );
}
