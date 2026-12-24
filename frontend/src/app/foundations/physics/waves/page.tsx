import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Travelling waves" };

export default function Page() {
  return (
    <ModelPage
      title="Travelling waves"
      lead="What moves when a wave passes?"
      tag={<>IB Foundations · Physics C.2</>}
      about={
        <>
          <p>
            A wave carries energy through a medium without carrying the medium along. Every point
            swings about its own place and copies the source, a little later the further away it is.
            Watch one point and compare it with the source.
          </p>
          <p>
            Limits: the wave is a perfect sine curve that never fades, in a medium where every
            frequency travels at the same speed.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.waves" />
    </ModelPage>
  );
}
