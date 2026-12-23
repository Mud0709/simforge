import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "The Doppler effect" };

export default function Page() {
  return (
    <ModelPage
      title="The Doppler effect"
      lead="How does motion change the wave you receive?"
      tag={<>IB Foundations · Physics C.5</>}
      about={
        <>
          <p>
            An ambulance sounds higher as it comes and lower once it has passed. Its waves are
            squeezed in front and stretched behind. Light does the same, which is how we know that
            distant galaxies are moving away.
          </p>
          <p>
            Limits: everything moves along the line that joins the source and the listener, in still
            air, and slower than the wave.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.doppler" />
    </ModelPage>
  );
}
