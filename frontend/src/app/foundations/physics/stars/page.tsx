import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Fusion and stars" };

export default function Page() {
  return (
    <ModelPage
      title="Fusion and stars"
      lead="How large is a star that looks like a dot?"
      tag={<>IB Foundations · Physics E.5</>}
      links={<Link href="/physics/orbits">See how planets circle a star</Link>}
      about={
        <>
          <p>
            A star shines because hydrogen fuses into helium in its core. That needs a very high
            temperature and density, so that the nuclei come close enough in spite of their
            repulsion. The pressure of the hot gas and its radiation pushes outwards and balances
            gravity. How bright a star is depends on its size and its temperature, L = 4πR²σT⁴, so
            its light tells you its radius. Heavier stars use up their hydrogen much faster and end
            as neutron stars or black holes; lighter ones end as white dwarfs.
          </p>
          <p>
            Limits: the regions of the diagram are rough outlines. Mass and lifetime are estimates
            from the luminosity and can be wrong by a factor of two.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.stars" />
    </ModelPage>
  );
}
