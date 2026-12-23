import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Standing waves" };

export default function Page() {
  return (
    <ModelPage
      title="Standing waves"
      lead="Which notes can a string or pipe play?"
      tag={<>IB Foundations · Physics C.4</>}
      about={
        <>
          <p>
            A string held at both ends can only vibrate in shapes that fit its length. Each shape is
            a harmonic with its own frequency, and together they are the notes it can play. Air in a
            pipe does the same, with an antinode at each open end and a node at a closed one.
          </p>
          <p>
            Limits: the string is perfectly flexible, and the antinode is taken to be exactly at the
            open end of a pipe. In a real pipe it is slightly outside.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.standing_waves" />
    </ModelPage>
  );
}
