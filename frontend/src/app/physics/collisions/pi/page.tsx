import type { Metadata } from "next";
import Link from "next/link";

import { PiLab } from "@/components/PiLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Collisions that count π" };

export default function PiPage() {
  return (
    <ModelPage
      title="Collisions that count π"
      words={["pi"]}
      lead="How can collisions count the digits of π?"
      links={<Link href="/physics/collisions">Set up your own blocks</Link>}
      about={
        <>
          <p>
            A small block rests between a wall and a big block that slides towards it. Nothing loses
            energy. Make the big block 100 times heavier for each extra digit and count every
            collision, with the wall and between the blocks.
          </p>
          <p>
            The count always equals a formula with π in it, and that is proved. For the number of
            digits here it also gives the digits of π exactly. Whether it does so for every number
            of digits is believed, not proved.
          </p>
        </>
      }
    >
      <PiLab />
    </ModelPage>
  );
}
