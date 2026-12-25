import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Fission" };

export default function Page() {
  return (
    <ModelPage
      title="Fission"
      lead="What keeps a reactor from running away?"
      tag={<>IB Foundations · Physics E.4</>}
      about={
        <>
          <p>
            A slow neutron splits a uranium-235 nucleus into two smaller ones. They are lighter than
            what went in, and the missing mass becomes energy. Two or three neutrons come out as
            well. If on average exactly one of them causes the next fission, the reactor runs
            steadily. Control rods absorb the others, a moderator slows them down, and a thick
            shield keeps the radiation in. The heat drives turbines through a heat exchanger. The
            products stay radioactive for a long time and must be cooled and stored safely.
          </p>
          <p>
            Limits: the shares of neutrons are made up, and all of a generation act at once. In a
            real reactor a few come seconds late, which gives the rods time to move.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.fission" />
    </ModelPage>
  );
}
