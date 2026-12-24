import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Forces on a slope" };

export default function Page() {
  return (
    <ModelPage
      title="Forces on a slope"
      lead="Will the block slide?"
      tag={<>IB Foundations · Physics A.2</>}
      about={
        <>
          <p>
            Two forces decide whether a block on a slope stays put: the part of its weight that
            points down the slope, and the friction that resists it. Static friction only pushes
            back as hard as it needs to, up to a limit. Once the block moves, the weaker dynamic
            friction takes over.
          </p>
          <p>
            Limits: the block is treated as a point, so it slides and never tips over. Friction is
            taken as proportional to the normal force and the same at every speed, and there is no
            air resistance.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.slope" />
    </ModelPage>
  );
}
