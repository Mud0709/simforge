import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Refraction" };

export default function Page() {
  return (
    <ModelPage
      title="Refraction"
      lead="Where does light go when it meets glass?"
      tag={<>IB Foundations · Physics C.3</>}
      links={
        <Link href="/foundations/physics/interference">See what happens when two waves meet</Link>
      }
      about={
        <>
          <p>
            Light is slower in glass than in air. When a crest meets the boundary at an angle, one
            end slows down first and the crest turns, like a car with one wheel in the mud. Going
            the other way, from slow to fast, it turns away from the normal. Beyond the critical
            angle there is no direction left for it, and all of the light is reflected. That is what
            keeps it inside an optical fibre.
          </p>
          <p>
            Limits: the boundary is flat, and every colour has the same index. In real glass blue
            bends a little more than red.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.refraction" />
    </ModelPage>
  );
}
