import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Work, energy and power" };

export default function Page() {
  return (
    <ModelPage
      title="Work, energy and power"
      lead="Where does the energy go?"
      tag={<>IB Foundations · Physics A.3</>}
      about={
        <>
          <p>
            A ride at the top of a track has energy stored as height. On the way down that becomes
            movement, and resistance turns some of it into heat and sound. The total never changes.
            Switch to the motor to see how much of the energy it takes in does something useful.
          </p>
          <p>
            Limits: the resistive force is the same all along the track, and the ball is treated as
            a point that slides, so none of its energy goes into spinning. The motor lifts at a
            steady speed.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.energy" />
    </ModelPage>
  );
}
