import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { CollisionsLab } from "@/components/CollisionsLab";

export const metadata: Metadata = { title: "Collisions" };

export default function CollisionsPage() {
  return (
    <ModelPage
      title="Collisions on a line"
      links={
        <>
          <Link href="/physics/collisions/pi">Count to π with two blocks</Link>
          <Link href="/physics/collisions/discs">Discs in a box</Link>
          <Link href="/physics/gas">Kinetic gas</Link>
        </>
      }
      words={["pi", "restitution", "eventCap"]}
      lead="What does a collision keep, and what does it lose?"
      about={
        <>
          <p>
            Up to four blocks slide on a line without friction, with walls if you want them. Each
            block keeps a constant velocity until it hits something, and the time of each hit is
            worked out exactly from the gap and the closing speed. The coefficient of restitution{" "}
            <i>e</i> is how bouncy the hits are: at 1 no kinetic energy is lost, and at 0 the blocks
            stick together.
          </p>
          <p>
            Limits: the blocks are perfectly stiff and each hit takes no time at all. When several
            hits happen at the same instant they are worked out one pair at a time.
          </p>
        </>
      }
    >
      <CollisionsLab />
    </ModelPage>
  );
}
